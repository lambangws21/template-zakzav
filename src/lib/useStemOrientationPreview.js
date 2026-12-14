import { useEffect, useRef, useState } from "react";

export default function useStemOrientationPreview(request) {
  const [frame, setFrame] = useState(null);
  const workerRef = useRef(null);
  const latest = useRef(null);
  const submitted = useRef(null);

  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    submitted.current = null;
    latest.current = null;
  }, []);

  useEffect(() => {
    latest.current = request;
    if (!request) {
      setFrame(null);
      return;
    }
    if (typeof OffscreenCanvas === "undefined") return;

    function submit() {
      if (!latest.current || submitted.current || !workerRef.current) return;
      submitted.current = latest.current;
      workerRef.current.postMessage(submitted.current);
    }

    if (!workerRef.current) {
      try {
        const worker = new Worker("/tha-demo/stem-preview-worker.js", { type: "module" });
        workerRef.current = worker;
        worker.onmessage = ({ data }) => {
          const completed = submitted.current;
          submitted.current = null;
          if (data.image && latest.current?.id === data.id && latest.current?.seated === data.seated) {
            setFrame(data);
          } else {
            data.image?.close();
          }
          if (latest.current !== completed) submit();
        };
        worker.onerror = () => { submitted.current = null; };
      } catch {
        return;
      }
    }
    submit();
  }, [request]);

  useEffect(() => () => { frame?.image.close(); }, [frame]);

  return request && frame?.id === request.id && frame.seated === request.seated ? frame : null;
}
