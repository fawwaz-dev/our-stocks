import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#050811] px-4 text-center text-slate-200">
      <h1 className="text-2xl font-bold text-white">Halaman Tidak Ditemukan</h1>
      <p className="mt-2 text-sm text-slate-400">
        Halaman atau kode emiten yang Anda tuju tidak tersedia.
      </p>
      <Link
        href="/"
        className="mt-5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
      >
        Kembali ke Dashboard OurStocks IDX
      </Link>
    </div>
  );
}
