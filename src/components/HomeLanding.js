"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  CircleAlert,
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  LoaderCircle,
  LockKeyhole,
  Ruler,
  Save,
  Upload,
  X,
} from "lucide-react";
import { signInWithEmail } from "@/lib/authServices";
import styles from "./HomeLanding.module.css";

const steps = [
  { icon: Upload, label: "Unggah", note: "Buka gambar radiografi." },
  {
    icon: Ruler,
    label: "Kalibrasi & ukur",
    note: "Tetapkan skala dan buat pengukuran.",
  },
  {
    icon: Layers,
    label: "Templating",
    note: "Pilih dan tempatkan template implant.",
  },
  { icon: Save, label: "Simpan", note: "Simpan proyek atau ekspor laporan." },
];

export default function HomeLanding() {
  const loginDialogRef = useRef(null);
  const loginTriggerRef = useRef(null);
  const emailInputRef = useRef(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const signIn = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    const result = await signInWithEmail(email, password);
    if (result.error) {
      const invalid = /user-not-found|wrong-password|invalid-credential/i.test(
        result.error,
      );
      setError(
        invalid
          ? "Email atau kata sandi tidak valid."
          : "Login belum berhasil. Periksa koneksi lalu coba lagi.",
      );
      setLoading(false);
      return;
    }
    router.replace("/simple");
  };

  const showLogin = (event) => {
    loginTriggerRef.current = event.currentTarget;
    setError("");
    setShowPassword(false);
    loginDialogRef.current.showModal();
    emailInputRef.current.focus();
  };

  const keepLoginFocus = (event) => {
    if (event.key !== "Tab") return;

    const controls = event.currentTarget.querySelectorAll(
      "button:enabled, input:enabled",
    );
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.target !== (event.shiftKey ? first : last)) return;

    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  };

  return (
    <main className={styles.homeLanding} id="beranda">
      <header className={styles.homeHeader}>
        <div className={styles.homeHeaderInner}>
          <a
            className={styles.homeBrand}
            href="#beranda"
            aria-label="Zakzav Templating"
          >
            <span className={styles.homeBrandMark} aria-hidden="true">
              Z
            </span>
            <span>Zakzav Templating</span>
          </a>
          <nav className={styles.homeNav} aria-label="Navigasi utama">
            <a href="#alur">Alur kerja</a>
            <a href="mailto:support@zakzav.com">Kontak</a>
          </nav>
          <button
            type="button"
            className={styles.homeHeaderAction}
            onClick={showLogin}
          >
            Masuk <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section
        className={styles.homeHero}
        id="fitur"
        aria-labelledby="home-title"
      >
        <div className={styles.homeCopy}>
          <h1 className={styles.homeTitle} id="home-title">
            Perencanaan <em>ortopedi digital.</em>
          </h1>
          <p className={styles.homeSubtitle}>
            Ukur radiografi, tempatkan template implant, dan susun laporan
            perencanaan dari satu workspace.
          </p>
          <div className={styles.homeActions}>
            <button
              type="button"
              className={styles.homePrimary}
              onClick={showLogin}
            >
              Buka workspace <ArrowRight size={19} aria-hidden="true" />
            </button>
            <a className={styles.homeSecondary} href="#alur">
              Lihat alur kerja <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
        <figure
          className={styles.homePreview}
          aria-label="Ilustrasi tampilan workspace perencanaan hip"
        >
          <div className={styles.previewHeader}>
            <span>
              <Crosshair size={16} aria-hidden="true" /> Hip Planning
            </span>
            <span className={styles.previewView}>AP</span>
          </div>
          <div className={styles.previewCanvas} aria-hidden="true">
            <img
              src="/hip-planning-preview.webp"
              alt=""
              width="1536"
              height="1024"
            />
            <span className={styles.previewAxis} />
            <span className={styles.previewTarget} />
          </div>
          <figcaption className={styles.previewCaption}>
            Ilustrasi workspace · Tampilan AP
          </figcaption>
        </figure>
      </section>

      <section
        className={styles.homeFlow}
        id="alur"
        aria-labelledby="home-flow-title"
      >
        <h2 id="home-flow-title">Alur kerja</h2>
        <ol className={styles.homeSteps}>
          {steps.map(({ icon: Icon, label, note }) => (
            <li className={styles.homeStep} key={label}>
              <Icon size={21} aria-hidden="true" />
              <div>
                <strong>{label}</strong>
                <p>{note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <footer className={styles.homeFooter} id="tentang">
        <div className={styles.homeFooterInner}>
          <span>© 2026 Zakzav Templating</span>
          <a href="mailto:support@zakzav.com">support@zakzav.com</a>
        </div>
      </footer>

      <dialog
        id="home-login-dialog"
        ref={loginDialogRef}
        className={styles.homeLogin}
        aria-labelledby="home-login-title"
        aria-describedby="home-login-description"
        onClose={() => loginTriggerRef.current?.focus()}
        onKeyDown={keepLoginFocus}
        onClick={(event) => {
          const dialog = event.currentTarget;
          if (event.target !== dialog) return;
          const { left, right, top, bottom } = dialog.getBoundingClientRect();
          if (
            event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom
          ) {
            dialog.close();
          }
        }}
      >
        <button
          type="button"
          className={styles.homeLoginClose}
          onClick={() => loginDialogRef.current.close()}
          aria-label="Tutup login"
        >
          <X size={16} />
        </button>
        <span className={styles.homeBrandMark} aria-hidden="true">
          Z
        </span>
        <h2 id="home-login-title">Masuk ke Zakzav</h2>
        <p id="home-login-description" className={styles.homeLoginIntro}>
          Gunakan akun Anda untuk melanjutkan ke workspace.
        </p>
        <form className={styles.homeForm} onSubmit={signIn}>
          <label>
            Email
            <input
              ref={emailInputRef}
              className={styles.homeInput}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="email@contoh.com"
              required
              disabled={loading}
            />
          </label>
          <div className={styles.homeField}>
            <label htmlFor="home-login-password">Kata sandi</label>
            <div className={styles.homePassword}>
              <input
                id="home-login-password"
                className={styles.homeInput}
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                disabled={loading}
              />
              <button
                type="button"
                className={styles.homePasswordToggle}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                onClick={() => setShowPassword((visible) => !visible)}
                disabled={loading}
              >
                {showPassword ? (
                  <EyeOff size={19} aria-hidden="true" />
                ) : (
                  <Eye size={19} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          {error && (
            <p className={styles.homeError} role="alert">
              <CircleAlert size={17} aria-hidden="true" /> {error}
            </p>
          )}
          <button
            type="submit"
            className={styles.homePrimary}
            disabled={loading}
          >
            {loading ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <LockKeyhole size={15} />
            )}
            {loading ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </dialog>
    </main>
  );
}
