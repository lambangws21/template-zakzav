import { screwLengths } from "../../../public/tha-demo/projection.js";

type Props = {
  values?: number[];
  onChange: (values: number[]) => void;
  position?: "original" | "superior";
  onPositionChange: (value: "original" | "superior") => void;
  className?: string;
};

export default function CupScrewFields({ values, onChange, position, onPositionChange, className }: Props) {
  return (
    <div className={className} role="group" aria-label="Bone screw Cup">
      {[0, 1, 2].map((index) => (
        <label key={index}>
          Screw {index + 1}
          <select
            aria-label={`Panjang screw ${index + 1}`}
            value={values?.[index] ?? 0}
            onChange={(event) => {
              const length = Number(event.target.value);
              onChange([0, 1, 2].map((hole) => hole === index ? length : values?.[hole] ?? 0));
            }}
          >
            <option value={0}>Tanpa screw</option>
            {screwLengths.map((length) => <option key={length} value={length}>{length} mm</option>)}
          </select>
        </label>
      ))}
      <label>
        Posisi screw
        <select aria-label="Posisi screw" value={position ?? "original"}
          onChange={(event) => onPositionChange(event.target.value === "superior" ? "superior" : "original")}>
          <option value="original">Bawaan model</option>
          <option value="superior">Superior (atas AP)</option>
        </select>
      </label>
    </div>
  );
}
