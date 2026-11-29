"use client";

import React, { useId, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ─── Types ────────────────────────────────────────────────────────────────────

type Severity = "mild" | "moderate" | "severe";
type Phase = "early" | "late" | "any";

interface Solution {
  title: string;
  steps: string[];
  type: "conservative" | "surgical" | "diagnostic";
}

interface Reference {
  authors: string;
  year: number;
  title: string;
  journal: string;
  url: string;
  note?: string; // catatan relevansi spesifik
}

interface Problem {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  lightColor: string;
  severity: Severity;
  phase: Phase;
  incidence: string;
  description: string;
  causes: string[];
  solutions: Solution[];
  references: Reference[];
}

// ─── Data ─────────────────────────────────────────────────────────────────────

const PROBLEMS: Problem[] = [
  {
    id: "stiffness",
    title: "Kekakuan Sendi",
    subtitle: "Arthrofibrosis / Limited ROM",
    color: "#6366f1",
    lightColor: "#e0e7ff",
    severity: "moderate",
    phase: "early",
    incidence: "~1.3–13%",
    description:
      "ROM post-op < 90° fleksi atau ekstensi lag > 10°. Terjadi akibat pembentukan jaringan parut berlebihan dalam kapsul sendi. Prevalensi rata-rata 4.54% pada studi terkini.",
    causes: [
      "Tight flexion/extension gap intraoperatif",
      "Komponen oversized atau malposisi",
      "Rehabilitasi tidak adekuat",
      "Pre-op ROM yang sudah terbatas",
      "Hematoma post-op yang tidak tertangani",
    ],
    solutions: [
      {
        title: "Fisioterapi Intensif",
        type: "conservative",
        steps: [
          "CPM (Continuous Passive Motion) 6–8 jam/hari",
          "Stretching aktif-pasif terstruktur",
          "Hydroterapi untuk mengurangi nyeri saat latihan",
          "Target ROM > 90° dalam 6 minggu",
        ],
      },
      {
        title: "Manipulation Under Anesthesia (MUA)",
        type: "surgical",
        steps: [
          "Dilakukan < 3 bulan post-op (gain fleksi 2× lebih besar vs delayed)",
          "GA atau spinal anestesi",
          "Manipulasi bertahap: fleksi paksa lembut + ekstensi",
          "Perhatian: 17.2% kasus MUA memerlukan intervensi lanjutan",
        ],
      },
      {
        title: "Arthroscopic Lysis of Adhesions",
        type: "surgical",
        steps: [
          "Jika MUA gagal atau > 6 bulan post-op",
          "Release kapsul anterior + posterior",
          "Reseksi jaringan parut supra-infrapatellar",
          "Rehab intensif segera post-prosedur",
        ],
      },
    ],
    references: [
      {
        authors: "Ippolito JA, et al.",
        year: 2024,
        title: "Outcomes of Early Versus Delayed Manipulation Under Anesthesia for Stiffness Following Total Knee Arthroplasty: A Systematic Review and Meta-Analysis",
        journal: "The Journal of Arthroplasty",
        url: "https://www.arthroplastyjournal.org/article/S0883-5403(24)00531-X/abstract",
        note: "Early MUA gain fleksi 2× lebih besar; 17.2% reoperation rate",
      },
      {
        authors: "Thiengwittayaporn S, et al.",
        year: 2021,
        title: "Stiffness After Total Knee Arthroplasty: Prevalence and Treatment Outcome",
        journal: "PMC / Orthopedic Surgery",
        url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8544175/",
        note: "Prevalensi stiffness 4.54%; rentang 1.3–13%",
      },
      {
        authors: "Christensen CP, et al.",
        year: 2022,
        title: "Manipulation Following Primary Total Knee Arthroplasty is Associated With Increased Rates of Infection and Revision",
        journal: "PubMed / Journal of Arthroplasty",
        url: "https://pubmed.ncbi.nlm.nih.gov/36191695/",
        note: "MUA meningkatkan risiko infeksi dan revisi",
      },
    ],
  },
  {
    id: "instability",
    title: "Instabilitas Lutut",
    subtitle: "Varus / Valgus / Flexion Instability",
    color: "#f97316",
    lightColor: "#ffedd5",
    severity: "severe",
    phase: "any",
    incidence: "~1–3%",
    description:
      "Lutut terasa 'giving way', nyeri, efusi berulang. Dapat berupa instabilitas koronal (varus/valgus), sagital (fleksi), atau global.",
    causes: [
      "Ketidakseimbangan flexion/extension gap",
      "Kerusakan atau tidak terpantaunya MCL/LCL",
      "Undersizing komponen femoral",
      "Tibial slope berlebihan",
      "Kelemahan otot quadriceps berat",
    ],
    solutions: [
      {
        title: "Penguatan Otot & Bracing",
        type: "conservative",
        steps: [
          "Program penguatan quadriceps + hamstring",
          "Knee brace korektif varus/valgus 3–6 bulan",
          "Propriosepsi training bertahap",
          "Evaluasi ulang jika tidak membaik dalam 3 bulan",
        ],
      },
      {
        title: "Evaluasi Diagnostik",
        type: "diagnostic",
        steps: [
          "X-ray stress views: ukur opening varus/valgus",
          "Fluoroscopy dinamis: cek gap fleksi",
          "CT scan: evaluasi rotasi komponen",
          "Klasifikasi: ligamentous vs bony vs component",
        ],
      },
      {
        title: "Revision TKR",
        type: "surgical",
        steps: [
          "Ganti ke constrained condylar knee (CCK) atau hinged",
          "Koreksi tibial slope yang berlebihan",
          "Rekonstruksi atau augmentasi ligamen",
          "Pertimbangkan stem extension untuk fiksasi lebih baik",
        ],
      },
    ],
    references: [
      {
        authors: "Vanlommel J, et al.",
        year: 2024,
        title: "Trends and Epidemiology in Revision Total Knee Arthroplasty: A Large Database Study",
        journal: "The Journal of Arthroplasty / PubMed",
        url: "https://pubmed.ncbi.nlm.nih.gov/39622423/",
        note: "Instabilitas: 7% penyebab revisi TKA; tren meningkat dari 1,369 → 2,610 per 100k TKA",
      },
      {
        authors: "Abdel MP, et al.",
        year: 2014,
        title: "Current Modes of Failure in TKA: Infection, Instability, and Stiffness Predominate",
        journal: "PMC / Clinical Orthopaedics and Related Research",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4048402/",
        note: "Instabilitas sebagai salah satu 3 penyebab utama kegagalan TKA",
      },
    ],
  },
  {
    id: "anterior_pain",
    title: "Nyeri Anterior Lutut",
    subtitle: "Patellofemoral Syndrome Post-TKR",
    color: "#ec4899",
    lightColor: "#fce7f3",
    severity: "mild",
    phase: "any",
    incidence: "~5–30%",
    description:
      "Nyeri di sekitar patela, krepitasi, atau clunk saat naik turun tangga. Salah satu keluhan paling umum post-TKR.",
    causes: [
      "Patella tidak di-resurface (tanpa resurfacing)",
      "Maltracking patela: komponen femoral overrotasi internal",
      "Overhang komponen femoral anterior",
      "Patellar clunk syndrome (PS-design)",
      "Insufficient lateral release",
    ],
    solutions: [
      {
        title: "Konservatif & Fisioterapi",
        type: "conservative",
        steps: [
          "Penguatan VMO (Vastus Medialis Oblique)",
          "Taping McConnell untuk koreksi tracking",
          "NSAID dan injeksi kortikosteroid intraartikular",
          "Hindari aktivitas high-impact (naik tangga berulang)",
        ],
      },
      {
        title: "Arthroscopic Debridement",
        type: "surgical",
        steps: [
          "Reseksi fibrous nodule penyebab clunk syndrome",
          "Lateral retinacular release jika tracking buruk",
          "Bersihkan osteophyte residual di trochlear groove",
          "Evaluasi tracking patela di bawah visualisasi langsung",
        ],
      },
      {
        title: "Patellar Resurfacing / Revision",
        type: "surgical",
        steps: [
          "Secondary patellar resurfacing jika belum dilakukan",
          "Koreksi rotasi komponen femoral (revision)",
          "Medialisasi tibial tubercle jika TT-TG > 20 mm",
          "Ganti femoral component dengan trochlear groove lebih dalam",
        ],
      },
    ],
    references: [
      {
        authors: "Parvizi J, et al.",
        year: 2018,
        title: "Complications of Total Knee Arthroplasty: Standardized List and Definitions of The Knee Society",
        journal: "PMC / Clinical Orthopaedics and Related Research",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3528930/",
        note: "Klasifikasi standar komplikasi TKA termasuk nyeri anterior",
      },
      {
        authors: "Meftah M, et al.",
        year: 2016,
        title: "Complications after Total Knee Arthroplasty: Stiffness, Periprosthetic Joint Infection, and Periprosthetic Fracture",
        journal: "IntechOpen",
        url: "https://www.intechopen.com/chapters/82864",
        note: "Nyeri anterior patellofemoral 5–30%; penyebab dan tatalaksana",
      },
    ],
  },
  {
    id: "loosening",
    title: "Aseptic Loosening",
    subtitle: "Pelepasan Komponen Non-Infeksi",
    color: "#eab308",
    lightColor: "#fef9c3",
    severity: "severe",
    phase: "late",
    incidence: "~1–2% per tahun",
    description:
      "Nyeri progresif, mobilitas komponen pada X-ray, lucent line > 2 mm. Umumnya terjadi > 5 tahun post-op akibat wear debris dan stress shielding.",
    causes: [
      "Osteolisis akibat polyethylene wear debris",
      "Malalignment mekanikal (varus stress berulang)",
      "Inadequate bone preparation / undersized implant",
      "Osteoporosis berat",
      "High-impact activity berlebihan",
    ],
    solutions: [
      {
        title: "Monitoring & Proteksi",
        type: "conservative",
        steps: [
          "Serial X-ray setiap 6 bulan untuk monitor progresi",
          "Modifikasi aktivitas: hindari high-impact",
          "Optimasi bone mineral density (bisphosphonat)",
          "Pertimbangkan operasi jika lucent line progresif",
        ],
      },
      {
        title: "Work-up Diagnostik",
        type: "diagnostic",
        steps: [
          "X-ray: perhatikan lucent line, subsidence, tilt",
          "CT scan: evaluasi osteolisis dan bone stock",
          "Bone scan: konfirmasi loosening vs infeksi",
          "Lab: CRP, ESR, aspirasi sendi untuk singkirkan PJI",
        ],
      },
      {
        title: "Revision TKR",
        type: "surgical",
        steps: [
          "Removal komponen longgar + curettage lesi osteolitik",
          "Bone graft atau augment untuk defek tulang",
          "Stem extension untuk distribusi beban lebih baik",
          "Pertimbangkan constrained design jika bone stock buruk",
        ],
      },
    ],
    references: [
      {
        authors: "Boese CK, et al.",
        year: 2024,
        title: "Septic complications are on the rise and aseptic loosening has decreased in total joint arthroplasty: an updated complication based analysis using worldwide arthroplasty registers",
        journal: "Archives of Orthopaedic and Trauma Surgery",
        url: "https://link.springer.com/article/10.1007/s00402-024-05379-2",
        note: "Aseptic loosening menurun (20.5% revisi); septic komplikasi meningkat — data register 2023–2024",
      },
      {
        authors: "Hasan S, et al.",
        year: 2024,
        title: "Comprehensive evaluation of risk factors for aseptic loosening in cemented TKA: Systematic review and meta-analysis",
        journal: "PMC / Knee Surgery",
        url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11260281/",
        note: "Faktor risiko loosening: malalignment, BMI, aktivitas high-impact",
      },
    ],
  },
  {
    id: "pji",
    title: "Infeksi Sendi Prostetik (PJI)",
    subtitle: "Periprosthetic Joint Infection",
    color: "#ef4444",
    lightColor: "#fee2e2",
    severity: "severe",
    phase: "any",
    incidence: "~1–2%",
    description:
      "Komplikasi paling serius post-TKR. Manifestasi: nyeri, bengkak, hangat, demam, atau sinus tract. Membutuhkan diagnosis dan tatalaksana cepat.",
    causes: [
      "Kontaminasi intraoperatif (Staph. aureus, CoNS)",
      "Hematogenous seeding dari fokus infeksi jauh",
      "Faktor risiko: DM, obesitas, imunosupresi, RA",
      "Wound healing yang buruk / dehiscence",
      "Operasi sebelumnya di lutut yang sama",
    ],
    solutions: [
      {
        title: "Diagnosis (Kriteria MSIS 2018)",
        type: "diagnostic",
        steps: [
          "Mayor: 2 kultur positif organisme sama ATAU sinus tract ke sendi",
          "Minor: CRP > 10 mg/L + ESR > 30 mm/h; leukosit sinovial > 3000/μL; PMN > 80%",
          "Alpha defensin / leukocyte esterase strip (sensitivitas tinggi)",
          "Biopsi periprosthetic tissue ≥3 sampel; alpha defensin sensitivitas 97.7%, spesifisitas 99.5%",
        ],
      },
      {
        title: "DAIR (Debridement, Antibiotics, Implant Retention)",
        type: "surgical",
        steps: [
          "Hanya untuk early acute PJI (< 4 minggu gejala)",
          "Implant masih stabil dan biofilm belum matur",
          "Debridement radikal + ganti poly insert",
          "Antibiotik IV 6 minggu + oral suppression",
        ],
      },
      {
        title: "Two-Stage Revision",
        type: "surgical",
        steps: [
          "Stage 1: Removal semua komponen + antibiotic spacer",
          "Antibiotik IV 6 minggu berdasarkan kultur",
          "Stage 2: Reimplantasi setelah marker infeksi normal",
          "Eradication rate ~85–90%; 5-year implant survival 71.7%",
        ],
      },
    ],
    references: [
      {
        authors: "Parvizi J, et al.",
        year: 2018,
        title: "The 2018 Definition of Periprosthetic Hip and Knee Infection (MSIS Criteria)",
        journal: "PMC / The Journal of Arthroplasty",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8559719/",
        note: "Kriteria diagnostik MSIS 2018; sensitivitas 97.7%, spesifisitas 99.5%",
      },
      {
        authors: "Alrashidi Y, et al.",
        year: 2024,
        title: "Advancements in treatment strategies for periprosthetic joint infections: A comprehensive review",
        journal: "PMC / Journal of Orthopaedic Surgery and Research",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11324841/",
        note: "DAIR, two-stage revision, antibiotik suppression; 5-year survival 71.7%",
      },
      {
        authors: "Varnum C, et al.",
        year: 2024,
        title: "Point of care testing for the diagnosis of periprosthetic joint infections: a review",
        journal: "SICOT-J",
        url: "https://www.sicot-j.org/articles/sicotj/full_html/2024/01/sicotj240041/sicotj240041.html",
        note: "Alpha defensin, leukocyte esterase sebagai biomarker POC",
      },
    ],
  },
  {
    id: "malalignment",
    title: "Malalignment Komponen",
    subtitle: "Malposisi Rotasi / Koronal / Sagital",
    color: "#14b8a6",
    lightColor: "#ccfbf1",
    severity: "moderate",
    phase: "early",
    incidence: "~2–5%",
    description:
      "Nyeri mekanis persisten, wear asimetris, patella maltracking. Sering baru terdeteksi pada follow-up 1–2 tahun post-op.",
    causes: [
      "Femoral component internal rotasi > 3°",
      "Tibial component varus > 3° pada standing X-ray",
      "Tibial slope berlebihan atau defisien",
      "Posterior condylar axis tidak akurat sebagai referensi",
      "Navigasi/robotic tidak digunakan atau error",
    ],
    solutions: [
      {
        title: "Evaluasi Diagnostik Lengkap",
        type: "diagnostic",
        steps: [
          "Long-leg alignment X-ray: ukur HKA axis",
          "CT rotational study: femoral & tibial rotation",
          "Fluoroscopy: cek posterior condylar contact",
          "Bandingkan dengan templating pre-op",
        ],
      },
      {
        title: "Konservatif (Malalignment Ringan)",
        type: "conservative",
        steps: [
          "Fisioterapi untuk kompensasi muskular",
          "Ortosis / heel wedge untuk koreksi varus ringan",
          "Monitoring serial 6 bulan",
          "Threshold revisi: malalignment > 5° atau simptomatik berat",
        ],
      },
      {
        title: "Component Revision",
        type: "surgical",
        steps: [
          "Isolated tibial revision untuk varus tibial",
          "Femoral revision untuk koreksi rotasi",
          "Distal femoral osteotomy jika malalignment ekstraartikular",
          "Pertimbangkan robot-assisted untuk presisi lebih tinggi",
        ],
      },
    ],
    references: [
      {
        authors: "Vigdorchik JM, et al.",
        year: 2025,
        title: "Why Are Primary Total Knee Arthroplasties Failing? A Systematic Review and Meta-Analysis",
        journal: "The Journal of Arthroplasty",
        url: "https://www.arthroplastyjournal.org/article/S0883-5403(25)00509-1/abstract",
        note: "Malalignment sebagai kontributor kegagalan TKA; data meta-analisis terbaru 2025",
      },
      {
        authors: "Abdel MP, et al.",
        year: 2014,
        title: "Current Modes of Failure in TKA: Infection, Instability, and Stiffness Predominate",
        journal: "PMC / Clinical Orthopaedics and Related Research",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4048402/",
        note: "Rotational malalignment femoral component sebagai penyebab patellofemoral problem",
      },
    ],
  },
  {
    id: "fracture",
    title: "Fraktur Periprostetik",
    subtitle: "Periprosthetic Fracture Post-TKR",
    color: "#a855f7",
    lightColor: "#f3e8ff",
    severity: "severe",
    phase: "late",
    incidence: "~0.3–2.5%",
    description:
      "Fraktur distal femur atau tibial proximal di sekitar implant. Umumnya akibat trauma minor pada tulang osteoporotik atau notching anterior femur.",
    causes: [
      "Anterior femoral notching saat chamfer cut",
      "Osteoporosis / bone mineral density rendah",
      "Osteolisis periprostetik yang melemahkan tulang",
      "Trauma jatuh (low-energy fall)",
      "Stress riser di ujung stem",
    ],
    solutions: [
      {
        title: "Evaluasi & Klasifikasi",
        type: "diagnostic",
        steps: [
          "X-ray: lokasi, displacement, kondisi implant",
          "CT scan: detail fraktur + evaluasi loosening",
          "Klasifikasi Su (distal femur): Su I 27%, Su II 41%, Su III 32%",
          "Klasifikasi Felix (tibia): kategori I–III, subgroup A–C",
        ],
      },
      {
        title: "Osteosintesis (Implant Stabil)",
        type: "surgical",
        steps: [
          "ORIF dengan LISS plate / retrograde IM nail",
          "Retrograde nail: hanya jika intercondylar box cukup",
          "Augmentasi dengan bone graft jika defek tulang",
          "Nonunion rate ~10%; pertimbangkan early bone grafting",
        ],
      },
      {
        title: "Revision + Osteosintesis (Implant Longgar)",
        type: "surgical",
        steps: [
          "Revision TKR dengan distal femoral replacement (DFR)",
          "Tumor prosthesis atau megaprosthesis untuk bone stock minimal",
          "Stem extension melewati zona fraktur",
          "Rehab mobilisasi dini dengan WB sesuai toleransi",
        ],
      },
    ],
    references: [
      {
        authors: "Lizaur-Utrilla A, et al.",
        year: 2021,
        title: "Periprosthetic fracture management around total knee arthroplasty",
        journal: "PMC / EFORT Open Reviews",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7876523/",
        note: "Klasifikasi Su & Felix; insidensi ~2% primary TKA; nonunion rate 10%",
      },
      {
        authors: "Meftah M, et al.",
        year: 2019,
        title: "Periprosthetic fractures of the knee: a comprehensive review",
        journal: "PMC / European Journal of Orthopaedic Surgery",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7138771/",
        note: "Anterior notching sebagai faktor risiko; algoritma tatalaksana ORIF vs revision",
      },
    ],
  },
  {
    id: "gap_imbalance",
    title: "Gap Imbalance",
    subtitle: "Flexion / Extension Gap Mismatch",
    color: "#22c55e",
    lightColor: "#dcfce7",
    severity: "moderate",
    phase: "early",
    incidence: "~3–7%",
    description:
      "Fleksi gap ≠ ekstensi gap, menyebabkan instabilitas di salah satu range atau overstuffing yang membatasi ROM. Sering dideteksi saat trial reduction.",
    causes: [
      "Reseksi distal femur berlebihan (↑ ekstensi gap)",
      "Tibial slope berlebihan (↑ fleksi gap)",
      "Undersizing atau oversizing komponen femoral",
      "Posterior condylar offset tidak terkompensasi",
      "PCL tidak seimbang (CR-design)",
    ],
    solutions: [
      {
        title: "Intraoperative Correction",
        type: "surgical",
        steps: [
          "Gunakan spacer block / tensor untuk ukur gap akurat",
          "Tight fleksi gap: up-size femoral atau tambah posterior slope",
          "Tight ekstensi gap: distal femoral augment atau reseksi lebih",
          "Asymmetric gap: koreksi rotasi femoral component",
        ],
      },
      {
        title: "Poly Exchange (Simptomatik Pasca-Op)",
        type: "surgical",
        steps: [
          "Ganti poly insert ke ketebalan lebih sesuai",
          "Hanya jika komponen well-fixed dan aligned",
          "Re-evaluasi balance dengan tensor intraop",
          "Pertimbangkan revision jika poly exchange tidak cukup",
        ],
      },
      {
        title: "Fisioterapi Gap-Targeted",
        type: "conservative",
        steps: [
          "Ekstensi lag: prone hanging, extension board stretch",
          "Fleksi terbatas: heel-slide, CPM, wall slide",
          "Quadriceps setting untuk stabilisasi dinamis",
          "Monitor progress ROM setiap 2 minggu",
        ],
      },
    ],
    references: [
      {
        authors: "Abdel MP, et al.",
        year: 2014,
        title: "Current Modes of Failure in TKA: Infection, Instability, and Stiffness Predominate",
        journal: "PMC / Clinical Orthopaedics and Related Research",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4048402/",
        note: "Gap imbalance sebagai mekanisme instabilitas dan stiffness post-TKA",
      },
      {
        authors: "Vigdorchik JM, et al.",
        year: 2025,
        title: "Why Are Primary Total Knee Arthroplasties Failing? A Systematic Review and Meta-Analysis",
        journal: "The Journal of Arthroplasty",
        url: "https://www.arthroplastyjournal.org/article/S0883-5403(25)00509-1/abstract",
        note: "Flexion/extension gap mismatch sebagai kontributor utama kegagalan primer TKA",
      },
    ],
  },
];

// ─── Severity badge ───────────────────────────────────────────────────────────

const SEVERITY_LABEL: Record<Severity, string> = {
  mild: "Ringan",
  moderate: "Sedang",
  severe: "Berat",
};

const SEVERITY_COLOR: Record<Severity, string> = {
  mild: "#22c55e",
  moderate: "#f97316",
  severe: "#ef4444",
};

const PHASE_LABEL: Record<Phase, string> = {
  early: "< 3 bulan",
  late: "> 1 tahun",
  any: "Kapan saja",
};

const SOLUTION_TYPE_STYLE: Record<Solution["type"], { bg: string; label: string; dot: string }> = {
  conservative: { bg: "#dcfce7", label: "Konservatif", dot: "#22c55e" },
  surgical:     { bg: "#fee2e2", label: "Operatif",    dot: "#ef4444" },
  diagnostic:   { bg: "#e0f2fe", label: "Diagnostik",  dot: "#0ea5e9" },
};

// ─── Animated SVG per problem ─────────────────────────────────────────────────

function KneeAnatomy({
  tibialMotion = false,
  patellarMotion = false,
}: {
  tibialMotion?: false | "instability" | "varus";
  patellarMotion?: boolean;
}) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <g aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={`${gradientId}-bone`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#c5cbd2" />
          <stop offset="0.48" stopColor="#f2f1eb" />
          <stop offset="1" stopColor="#b6bec7" />
        </linearGradient>
        <linearGradient id={`${gradientId}-shaft`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#b9c1c9" />
          <stop offset="0.5" stopColor="#eeeDE7" />
          <stop offset="1" stopColor="#abb5bf" />
        </linearGradient>
        <radialGradient id={`${gradientId}-patella`} cx="38%" cy="32%">
          <stop offset="0" stopColor="#f6f4ee" />
          <stop offset="1" stopColor="#aeb8c2" />
        </radialGradient>
      </defs>

      {/* Distal femur with paired condyles and a visible intercondylar notch. */}
      <path
        d="M121 7 C123 31 120 53 115 73 C108 79 99 85 96 95 C92 107 99 119 111 121 C122 123 131 116 140 111 C149 116 158 123 169 121 C181 119 188 107 184 95 C181 85 172 79 165 73 C160 53 157 31 159 7 Z"
        fill={`url(#${gradientId}-bone)`} stroke="#8c98a4" strokeWidth="1.7"
      />
      <path d="M128 13 C130 42 126 66 119 84 M152 13 C150 42 154 66 161 84" fill="none" stroke="#fff" strokeOpacity=".52" strokeWidth="2.2" />
      <path d="M111 98 C117 91 126 91 134 98 M146 98 C154 91 163 91 169 98" fill="none" stroke="#778491" strokeOpacity=".72" strokeWidth="1.3" />
      <path d="M132 111 Q140 103 148 111" fill="none" stroke="#687582" strokeWidth="1.6" />

      {/* Tibial plateau and shaft. */}
      <motion.g
        style={{ transformOrigin: "140px 124px" }}
        animate={
          tibialMotion === "instability"
            ? { x: [0, 3, 0, -3, 0], rotate: [0, 2, 0, -2, 0] }
            : tibialMotion === "varus"
              ? { rotate: [0, 5, 0] }
              : undefined
        }
        transition={tibialMotion ? { duration: tibialMotion === "varus" ? 2.5 : 3.2, repeat: Infinity, ease: "easeInOut" } : undefined}
      >
        <path
          d="M99 124 Q113 118 128 120 Q140 123 152 120 Q168 118 181 124 L176 137 Q166 142 158 147 L154 194 Q140 198 126 194 L122 147 Q114 142 104 137 Z"
          fill={`url(#${gradientId}-shaft)`} stroke="#8c98a4" strokeWidth="1.7"
        />
        <path d="M110 127 Q125 124 138 127 M143 127 Q157 124 171 127" fill="none" stroke="#fff" strokeOpacity=".62" strokeWidth="2" />
        <path d="M132 143 L135 188 M148 143 L145 188" fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="1.5" />
        <path d="M140 122 L140 137" fill="none" stroke="#65717d" strokeOpacity=".75" strokeWidth="1.3" />

        {/* Fibula remains lateral to the tibia and moves with the lower leg. */}
        <path d="M184 137 Q191 130 198 135 Q203 140 198 147 L193 153 L190 190 Q185 194 180 190 L181 151 Q176 145 184 137 Z" fill={`url(#${gradientId}-bone)`} stroke="#8c98a4" strokeWidth="1.5" />
      </motion.g>
      <motion.g
        animate={patellarMotion ? { x: [0, 7, 0, -4, 0] } : undefined}
        transition={patellarMotion ? { duration: 2.8, repeat: Infinity, repeatDelay: 0.6, ease: "easeInOut" } : undefined}
      >
        <ellipse cx="140" cy="101" rx="10" ry="15" fill={`url(#${gradientId}-patella)`} stroke="#8995a1" strokeWidth="1.5" />
        <path d="M136 91 Q140 88 144 91 M135 108 Q140 112 145 108" fill="none" stroke="#fff" strokeOpacity=".58" strokeWidth="1.4" />
      </motion.g>
      <path d="M91 121 Q140 115 189 121" fill="none" stroke="#a8b2bc" strokeOpacity=".45" strokeWidth="1" strokeDasharray="2 3" />
    </g>
  );
}

function FemoralComponent({ color }: { color: string }) {
  return (
    <path
      d="M101 99 Q98 91 105 87 L116 83 L126 94 Q140 100 154 94 L164 83 L175 87 Q182 91 179 99 L175 105 Q166 111 155 106 Q140 101 125 106 Q114 111 105 105 Z"
      fill={color}
      fillOpacity=".72"
      stroke={color}
      strokeWidth="1.7"
    />
  );
}

function TibialComponent({ color }: { color: string }) {
  return (
    <g>
      <path d="M99 122 Q115 118 128 120 Q140 122 152 120 Q168 118 181 122 L177 127 Q160 130 140 128 Q120 130 103 127 Z" fill={color} fillOpacity=".82" stroke={color} strokeWidth="1.4" />
      <path d="M104 128 Q120 130 140 129 Q160 130 176 128 L173 133 Q158 135 140 134 Q122 135 107 133 Z" fill="#e2e8f0" fillOpacity=".88" stroke={color} strokeWidth="1" />
      <path d="M132 134 L135 153 Q140 157 145 153 L148 134 Z" fill={color} fillOpacity=".82" stroke={color} strokeWidth="1.2" />
      <path d="M104 125 Q122 128 140 127 Q158 128 176 125" fill="none" stroke="#f8fafc" strokeOpacity=".8" strokeWidth="1.2" />
    </g>
  );
}

function StiffnessAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy />
      <FemoralComponent color="#6366f1" />
      <TibialComponent color="#6366f1" />
      {/* ROM arc — restricted (only ~60deg) */}
      <motion.path
        d={`M${cx},110 A60,60,0,0,1,${cx + 60 * Math.sin((60 * Math.PI) / 180)},${110 + 60 * (1 - Math.cos((60 * Math.PI) / 180))}`}
        fill="none" stroke="#6366f1" strokeWidth={2.5} strokeDasharray="80" strokeDashoffset={80}
        animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.6, delay: 0.4 }}
      />
      <text x={cx + 52} y={155} fontSize={9} fill="#6366f1" fontWeight={800}>60°</text>
      {/* Restricted label */}
      <text x={cx + 62} y={111} textAnchor="middle" fontSize={8} fill="#ef4444" fontWeight={700}
        opacity={0.9}>ROM ↓</text>
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#6366f1" opacity={0.6} fontWeight={600}>Fleksi terbatas</text>
    </svg>
  );
}

function InstabilityAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy tibialMotion="instability" />
      <FemoralComponent color="#f97316" />
      <motion.g style={{ transformOrigin: `${cx}px 124px` }} animate={{ x: [0, 3, 0, -3, 0], rotate: [0, 2, 0, -2, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
        <TibialComponent color="#f97316" />
      </motion.g>
      <motion.path d={`M${cx+22},111 Q${cx+38},116 ${cx+43},128`} fill="none" stroke="#ef4444" strokeWidth={2.2} strokeLinecap="round" strokeDasharray="4 3" animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
      <path d={`M${cx+22},106 Q${cx+27},100 ${cx+33},105}`} fill="none" stroke="#f97316" strokeWidth={2} />
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#f97316" opacity={0.6} fontWeight={600}>Tibial shift lateral</text>
    </svg>
  );
}

function AnteriorPainAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy patellarMotion />
      <FemoralComponent color="#ec4899" />
      <TibialComponent color="#ec4899" />
      <path d="M140 84 C148 89 151 95 149 101 C147 107 143 111 140 117" fill="none" stroke="#ec4899" strokeWidth="1.6" strokeDasharray="3 3" />
      {/* Pain burst */}
      <motion.g animate={{ x: [0, 7, 0, -4, 0] }} transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 0.6, ease: "easeInOut" }}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
          <motion.line key={i}
            x1={cx + 13 * Math.cos((deg * Math.PI) / 180)}
            y1={101 + 18 * Math.sin((deg * Math.PI) / 180)}
            x2={cx + 19 * Math.cos((deg * Math.PI) / 180)}
            y2={101 + 25 * Math.sin((deg * Math.PI) / 180)}
            stroke="#ef4444" strokeWidth={1.5}
            initial={{ opacity: 0 }} animate={{ opacity: [0, 0.85, 0] }}
            transition={{ duration: 1, delay: 1.2 + i * 0.05, repeat: Infinity, repeatDelay: 2 }}
          />
        ))}
      </motion.g>
      <path d="M121 96 Q131 87 140 90 Q149 87 159 96" fill="none" stroke="#ec4899" strokeOpacity=".75" strokeWidth="2" strokeDasharray="3 3" />
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#ec4899" opacity={0.6} fontWeight={600}>Patella maltracking</text>
    </svg>
  );
}

function LooseningSvg() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy />
      <FemoralComponent color="#eab308" />
      <motion.g animate={{ y: [0, 3, 0] }} transition={{ duration: 3, delay: 0.8, repeat: Infinity, repeatDelay: 1, ease: "easeInOut" }}>
        <TibialComponent color="#eab308" />
      </motion.g>
      <motion.path d="M102 131 Q140 134 177 131" fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="3 3" animate={{ opacity: [0.1, 0.9, 0.1] }} transition={{ duration: 3, delay: 0.8, repeat: Infinity, repeatDelay: 1 }} />
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#eab308" opacity={0.7} fontWeight={600}>Subsidence + lucent line</text>
    </svg>
  );
}

function PjiAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy />
      {/* Effusion / swelling */}
      <FemoralComponent color="#ef4444" />
      <TibialComponent color="#ef4444" />
      <motion.ellipse cx={cx} cy={111} rx={35} ry={18}
        fill="#ef4444" opacity={0}
        animate={{ opacity: [0, 0.16, 0.16, 0], rx: [28, 38, 38, 28] }}
        transition={{ duration: 2.5, delay: 0.5, repeat: Infinity, repeatDelay: 0.5 }}
      />
      {/* Bacteria dots */}
      {[[-23, 105], [21, 108], [-16, 116], [15, 117], [0, 102]].map(([dx, dy], i) => (
        <motion.circle key={i} cx={cx + dx} cy={dy} r={3}
          fill="#ef4444"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1.3, 1], opacity: [0, 0.9, 0.6] }}
          transition={{ duration: 0.5, delay: 0.8 + i * 0.15, repeat: Infinity, repeatDelay: 3 }}
        />
      ))}
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#ef4444" opacity={0.7} fontWeight={600}>Efusi + tanda infeksi</text>
    </svg>
  );
}

function MalalignmentAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      {/* The femoral axis ends at the joint; the tibial axis starts at that same point. */}
      <line x1={cx} y1={10} x2={cx} y2={124} stroke="#14b8a6" strokeWidth={1.8} strokeDasharray="7 4" opacity={0.65} />
      <line x1={cx} y1={124} x2={cx} y2={185} stroke="#94a3b8" strokeWidth={1.4} strokeDasharray="5 4" opacity={0.42} />
      <motion.line
        x1={cx} y1={124} x2={cx + 5.3} y2={185}
        stroke="#14b8a6" strokeWidth={2} strokeDasharray="7 4" opacity={0.9}
        style={{ transformOrigin: `${cx}px 124px` }}
        animate={{ rotate: [0, 5, 0] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
      />
      <KneeAnatomy tibialMotion="varus" />
      <FemoralComponent color="#14b8a6" />
      <motion.g style={{ transformOrigin: `${cx}px 124px` }} animate={{ rotate: [0, 5, 0] }} transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}>
        <TibialComponent color="#14b8a6" />
      </motion.g>
      <circle cx={cx} cy={124} r={3} fill="#f8fafc" stroke="#14b8a6" strokeWidth={1.5} />
      <path d={`M${cx},108 A16,16 0 0 1 ${cx + 1.4},108.1`} fill="none" stroke="#14b8a6" strokeWidth={2} />
      <text x={cx + 8} y={105} fontSize={8} fill="#14b8a6" fontWeight={800}>5°</text>
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#14b8a6" opacity={0.6} fontWeight={600}>Tibial varus malignment</text>
    </svg>
  );
}

function FractureAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy />
      {/* Fracture line */}
      <motion.path d={`M${cx - 15},53 L${cx - 5},60 L${cx + 3},57 L${cx + 12},64`}
        fill="none" stroke="#ef4444" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray="42" strokeDashoffset={42}
        animate={{ strokeDashoffset: 0, x: [0, 1.5, 0] }} transition={{ strokeDashoffset: { duration: 0.55, delay: 0.4 }, x: { duration: 1.8, delay: 1.1, repeat: Infinity, ease: "easeInOut" } }}
      />
      <FemoralComponent color="#a855f7" />
      <TibialComponent color="#a855f7" />
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#a855f7" opacity={0.6} fontWeight={600}>Fraktur distal femur</text>
    </svg>
  );
}

function GapImbalanceAnim() {
  const W = 280, H = 200, cx = W / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 160 }}>
      <KneeAnatomy />
      <FemoralComponent color="#22c55e" />
      <TibialComponent color="#22c55e" />
      {/* Joint-line markers compare the medial and lateral extension spaces. */}
      <motion.line x1={cx + 43} y1={108} x2={cx + 43} y2={117}
        stroke="#22c55e" strokeWidth={2} strokeDasharray="9" strokeDashoffset={9}
        animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.3, delay: 0.4 }}
      />
      <text x={cx + 49} y={115} fontSize={7} fill="#22c55e" fontWeight={800}>EXT</text>
      <motion.line x1={cx + 43} y1={120} x2={cx + 43} y2={135}
        stroke="#f97316" strokeWidth={2} strokeDasharray="15" strokeDashoffset={15}
        animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.5, delay: 0.5 }}
      />
      <motion.line x1={cx+39} y1={120} x2={cx+47} y2={120} stroke="#f97316" strokeWidth={1.5}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} />
      <motion.line x1={cx+39} y1={135} x2={cx+47} y2={135} stroke="#f97316" strokeWidth={1.5}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} />
      <text x={cx + 49} y={131} fontSize={7} fill="#f97316" fontWeight={800}>FLX</text>
      <text x={cx} y={H - 6} textAnchor="middle" fontSize={8} fill="#22c55e" opacity={0.6} fontWeight={600}>Ext tight · Flx gap lebar</text>
    </svg>
  );
}

function ProblemIllustration({ id }: { id: string }) {
  switch (id) {
    case "stiffness":     return <StiffnessAnim />;
    case "instability":   return <InstabilityAnim />;
    case "anterior_pain": return <AnteriorPainAnim />;
    case "loosening":     return <LooseningSvg />;
    case "pji":           return <PjiAnim />;
    case "malalignment":  return <MalalignmentAnim />;
    case "fracture":      return <FractureAnim />;
    case "gap_imbalance": return <GapImbalanceAnim />;
    default:              return null;
  }
}

// ─── References Section ───────────────────────────────────────────────────────

function ReferencesSection({ refs, color }: { refs: Reference[]; color: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 text-left w-full group"
      >
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none"
          style={{ color }}>
          <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5 5.5h6M5 8h6M5 10.5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <span className="text-[9px] font-black uppercase tracking-widest" style={{ color }}>
          Referensi Jurnal ({refs.length})
        </span>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }} className="ml-auto">
          <svg className="w-3.5 h-3.5" viewBox="0 0 14 14" fill="none" style={{ color }}>
            <path d="M3 5L7 9L11 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </motion.div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="mt-2 space-y-2">
              {refs.map((ref, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.06 }}
                  className="rounded-xl border border-white/60 bg-white/50 px-3 py-2.5"
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="w-5 h-5 rounded-lg flex items-center justify-center text-[9px] font-black text-white shrink-0 mt-0.5"
                      style={{ backgroundColor: color }}
                    >
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-black text-slate-800 leading-snug">
                        {ref.authors} ({ref.year})
                      </p>
                      <p className="text-[10px] text-slate-600 leading-snug mt-0.5 italic">
                        {ref.title}
                      </p>
                      <p className="text-[9px] font-bold mt-0.5" style={{ color }}>
                        {ref.journal}
                      </p>
                      {ref.note && (
                        <p className="text-[9px] text-slate-400 mt-0.5 leading-snug">
                          ↳ {ref.note}
                        </p>
                      )}
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 mt-1.5 text-[9px] font-black rounded-lg px-2 py-0.5 text-white transition-opacity hover:opacity-80"
                        style={{ backgroundColor: color }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none">
                          <path d="M2 10L10 2M10 2H5M10 2V7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                        Buka Jurnal
                      </a>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Solution Card ────────────────────────────────────────────────────────────

function SolutionCard({ sol, index, color }: { sol: Solution; index: number; color: string }) {
  const [open, setOpen] = useState(false);
  const s = SOLUTION_TYPE_STYLE[sol.type];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      className="rounded-2xl border border-white/60 overflow-hidden"
      style={{ backgroundColor: s.bg + "99" }}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.dot }} />
        <div className="flex-1 min-w-0">
          <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: s.dot }}>
            {s.label}
          </span>
          <p className="text-[12px] font-black text-slate-800 leading-tight">{sol.title}</p>
        </div>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <svg className="w-4 h-4 text-slate-400" viewBox="0 0 16 16" fill="none">
            <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </motion.div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-3 space-y-1.5">
              {sol.steps.map((step, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: color }}
                  >
                    {i + 1}
                  </div>
                  <p className="text-[11px] text-slate-700 leading-snug">{step}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Problem Card (list item) ─────────────────────────────────────────────────

function ProblemListItem({
  problem, active, onClick,
}: {
  problem: Problem; active: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-2xl border px-3 py-2.5 transition-all hover:scale-[1.01] active:scale-95"
      style={{
        backgroundColor: active ? problem.lightColor : "rgba(255,255,255,0.5)",
        borderColor: active ? problem.color + "55" : "rgba(255,255,255,0.6)",
      }}
    >
      <div className="flex items-center gap-2">
        <div
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: problem.color }}
        />
        <span className="text-[11px] font-black text-slate-700 leading-tight line-clamp-1">
          {problem.title}
        </span>
        <span
          className="ml-auto text-[8px] font-black rounded-lg px-1.5 py-0.5 text-white shrink-0"
          style={{ backgroundColor: SEVERITY_COLOR[problem.severity] }}
        >
          {SEVERITY_LABEL[problem.severity]}
        </span>
      </div>
      <p className="text-[9px] text-slate-400 mt-0.5 ml-4 font-medium">{problem.incidence}</p>
    </button>
  );
}

// ─── Filter bar ───────────────────────────────────────────────────────────────

type FilterSeverity = "all" | Severity;
type FilterPhase = "all" | Phase;

// ─── Main Component ───────────────────────────────────────────────────────────

export default function TkrProblemsGuide({ embedded = false }: { embedded?: boolean }) {
  const [selected, setSelected] = useState<string>(PROBLEMS[0].id);
  const [filterSeverity, setFilterSeverity] = useState<FilterSeverity>("all");
  const [filterPhase, setFilterPhase] = useState<FilterPhase>("all");

  const filtered = PROBLEMS.filter(
    (p) =>
      (filterSeverity === "all" || p.severity === filterSeverity) &&
      (filterPhase === "all" || p.phase === filterPhase || p.phase === "any")
  );

  const problem = PROBLEMS.find((p) => p.id === selected) ?? PROBLEMS[0];

  // if selected is filtered out, reset
  const selectedVisible = filtered.some((p) => p.id === selected);

  return (
    <div className={`${embedded ? "min-h-0" : "min-h-screen"} bg-gradient-to-br from-slate-100 via-white to-slate-50 p-3 sm:p-5 lg:p-6`}>
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="mb-6 text-center">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
            Panduan Klinis TKR
          </p>
          <h1 className="text-2xl font-black text-slate-800">
            Problem & Solusi Post-TKR
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {PROBLEMS.length} komplikasi · Diagnosis · Tatalaksana
          </p>
        </div>

        {/* Filter row */}
        <div className="mb-4 flex flex-wrap gap-2 justify-center">
          {/* Severity filter */}
          <div className="flex gap-1 rounded-2xl border border-white/60 bg-white/50 p-1">
            {(["all", "mild", "moderate", "severe"] as FilterSeverity[]).map((s) => (
              <button key={s}
                onClick={() => setFilterSeverity(s)}
                className="rounded-xl px-2.5 py-1 text-[10px] font-black transition-all"
                style={filterSeverity === s
                  ? { backgroundColor: s === "all" ? "#64748b" : SEVERITY_COLOR[s as Severity], color: "#fff" }
                  : { color: "#94a3b8" }
                }
              >
                {s === "all" ? "Semua" : SEVERITY_LABEL[s as Severity]}
              </button>
            ))}
          </div>
          {/* Phase filter */}
          <div className="flex gap-1 rounded-2xl border border-white/60 bg-white/50 p-1">
            {(["all", "early", "late"] as FilterPhase[]).map((p) => (
              <button key={p}
                onClick={() => setFilterPhase(p)}
                className="rounded-xl px-2.5 py-1 text-[10px] font-black transition-all"
                style={filterPhase === p
                  ? { backgroundColor: "#475569", color: "#fff" }
                  : { color: "#94a3b8" }
                }
              >
                {p === "all" ? "Semua Fase" : PHASE_LABEL[p as Phase]}
              </button>
            ))}
          </div>
        </div>

        {/* Layout */}
        <div className="flex flex-col lg:flex-row gap-4">

          {/* Left: problem list */}
          <div className="lg:w-56 shrink-0 space-y-1.5">
            {filtered.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">Tidak ada data untuk filter ini.</p>
            )}
            {filtered.map((p) => (
              <ProblemListItem
                key={p.id}
                problem={p}
                active={p.id === selected && selectedVisible}
                onClick={() => setSelected(p.id)}
              />
            ))}
          </div>

          {/* Right: detail panel */}
          <div className="flex-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={problem.id}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.28 }}
                className="rounded-3xl border border-white/60 bg-white/70 backdrop-blur-sm shadow-[4px_4px_24px_rgba(148,163,184,0.15),-4px_-4px_24px_rgba(255,255,255,0.9)] overflow-hidden"
              >
                {/* Card header */}
                <div
                  className="px-5 pt-5 pb-3 flex items-start gap-3"
                  style={{ borderBottom: `2px solid ${problem.lightColor}` }}
                >
                  <div
                    className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: problem.lightColor }}
                  >
                    <div className="w-4 h-4 rounded-full" style={{ backgroundColor: problem.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[9px] font-black uppercase tracking-widest" style={{ color: problem.color }}>
                        Komplikasi TKR
                      </p>
                      <span
                        className="text-[8px] font-black rounded-lg px-1.5 py-0.5 text-white"
                        style={{ backgroundColor: SEVERITY_COLOR[problem.severity] }}
                      >
                        {SEVERITY_LABEL[problem.severity]}
                      </span>
                      <span className="text-[8px] font-bold text-slate-400 rounded-lg border border-slate-200 px-1.5 py-0.5">
                        {PHASE_LABEL[problem.phase]}
                      </span>
                    </div>
                    <h2 className="text-lg font-black text-slate-800 leading-tight">{problem.title}</h2>
                    <p className="text-[11px] text-slate-500 font-semibold">{problem.subtitle}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[8px] text-slate-400 font-bold">Insidensi</p>
                    <p className="text-sm font-black" style={{ color: problem.color }}>{problem.incidence}</p>
                  </div>
                </div>

                {/* Body */}
                <div className="p-5">
                  <div className="flex flex-col sm:flex-row gap-4">

                    {/* Illustration */}
                    <div
                      className="sm:w-48 shrink-0 rounded-2xl p-3"
                      style={{ backgroundColor: problem.lightColor + "55" }}
                    >
                      <AnimatePresence mode="wait">
                        <motion.div key={problem.id}
                          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                          transition={{ duration: 0.25 }}
                        >
                          <ProblemIllustration id={problem.id} />
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0 space-y-3">
                      {/* Description */}
                      <p className="text-[12px] text-slate-600 leading-relaxed">{problem.description}</p>

                      {/* Causes */}
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
                          Penyebab Umum
                        </p>
                        <div className="space-y-1">
                          {problem.causes.map((c, i) => (
                            <motion.div key={i}
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: i * 0.06 }}
                              className="flex items-start gap-2"
                            >
                              <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                                style={{ backgroundColor: problem.color }} />
                              <p className="text-[11px] text-slate-600">{c}</p>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Solutions */}
                  <div className="mt-4">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">
                      Pilihan Penyelesaian
                    </p>
                    <div className="space-y-2">
                      {problem.solutions.map((sol, i) => (
                        <SolutionCard key={i} sol={sol} index={i} color={problem.color} />
                      ))}
                    </div>
                  </div>

                  {/* References */}
                  <div
                    className="mt-4 rounded-2xl border px-4 py-3"
                    style={{ borderColor: problem.color + "33", backgroundColor: problem.lightColor + "44" }}
                  >
                    <ReferencesSection refs={problem.references} color={problem.color} />
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

        </div>

        <p className="mt-5 text-center text-[9px] text-slate-400 font-semibold">
          Panduan edukatif · Selalu sesuaikan dengan kondisi klinis individual pasien
        </p>
      </div>
    </div>
  );
}
