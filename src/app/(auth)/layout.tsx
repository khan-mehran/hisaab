import { HandCoinsIcon, ReceiptIcon, SendIcon, ShieldCheckIcon, WalletIcon, type LucideIcon } from "lucide-react";
import { InstallPrompt } from "@/components/app/install-prompt";

const HIGHLIGHTS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ReceiptIcon, title: "Every riyal accounted for", text: "Salary, expenses and what's left, month by month." },
  { icon: SendIcon, title: "Money sent home", text: "Each transfer in QAR and PKR at the day's rate." },
  { icon: HandCoinsIcon, title: "Debts and savings", text: "Who owes what, installments and what you've put aside." },
];

/**
 * Shared frame for login and signup: one dark scene in both light and dark, with the pitch on
 * the left (large screens only) and the form card on the right.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex-1 overflow-hidden bg-night text-white">
      <div aria-hidden className="grid-dots pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 size-[34rem] rounded-full bg-glow/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-40 -bottom-48 size-[34rem] rounded-full bg-glow-2/15 blur-3xl" />

      {/* Kept to a centred width so the pitch and the card stay close together on wide screens. */}
      <div className="relative mx-auto grid min-h-dvh w-full max-w-[1460px] lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-12 lg:px-10">
        <section className="flex flex-col px-6 py-5 lg:px-0 lg:py-12">
          <Wordmark />

          <div className="hidden flex-1 flex-col justify-center py-8 lg:flex">
            <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white/80 ring-1 ring-white/15">
              <span className="size-1.5 rounded-full bg-[#2ee6d6]" /> Salary in QAR, family in PKR
            </p>
            <h2 className="max-w-xl text-5xl leading-[1.05] font-bold">
              Know where <span className="text-on-night">every riyal</span> went, and what reached home.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/65">
              Your salary, spending, remittances, debts and savings in one place, in both currencies.
            </p>

            <Showcase />

            <ul className="mt-6 hidden max-w-xl gap-3 sm:grid-cols-3 [@media(min-height:900px)]:grid">
              {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur-sm">
                  <Icon className="size-5 text-on-night" aria-hidden />
                  <p className="mt-2.5 text-sm font-semibold">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/55">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="flex flex-col items-center px-4 pt-4 pb-10 sm:px-8 lg:px-0 lg:py-10">
          <div className="my-auto w-full max-w-md">
            <div className="rounded-3xl border border-white/10 bg-card p-6 text-card-foreground shadow-[0_40px_90px_-30px_rgb(0_0_0/0.75)] sm:p-9">
              {/* Shown before signing in too, so the app can be installed straight from here. */}
              <InstallPrompt />
              {children}
            </div>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-white/60">
              <ShieldCheckIcon className="size-4 text-[#2ee6d6]" aria-hidden /> Your numbers are private to your account.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-xl bg-aurora text-primary-foreground shadow-glow">
        <WalletIcon className="size-[18px]" aria-hidden />
      </span>
      <span className="leading-none">
        <span className="block font-heading text-[17px] font-bold tracking-tight">Hisaab</span>
        <span className="mt-1 block text-[10px] font-semibold tracking-[0.18em] text-white/50 uppercase">Expense tracker</span>
      </span>
    </span>
  );
}

/** Three floating sample cards. The figures are illustrative, so the whole group is decorative. */
function Showcase() {
  return (
    <div aria-hidden className="relative mt-10 h-[250px] max-w-xl">
      <div className="absolute top-10 left-0 w-44 animate-float rounded-2xl bg-white p-4 text-[#14132b] shadow-2xl [--tilt:-7deg] [animation-delay:-2s] motion-reduce:animate-none">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#625f7d]">
          <ReceiptIcon className="size-3.5" /> Expenses
        </p>
        <p className="num mt-2 font-heading text-xl font-bold">QAR 2,180</p>
        <div className="mt-3 flex h-10 items-end gap-1.5">
          {[45, 70, 35, 90, 55, 75].map((height, index) => (
            <span key={index} className="flex-1 rounded-sm bg-aurora opacity-80" style={{ height: `${height}%` }} />
          ))}
        </div>
      </div>

      <div className="absolute top-0 left-1/2 w-60 -translate-x-1/2 animate-float motion-reduce:animate-none">
        <div className="rounded-3xl bg-aurora p-5 text-primary-foreground shadow-[0_30px_80px_-20px_var(--glow-a)]">
          <p className="flex items-center gap-2 text-xs font-semibold opacity-85">
            <span className="flex size-7 items-center justify-center rounded-lg bg-white/15">
              <WalletIcon className="size-3.5" />
            </span>
            Balance
          </p>
          <p className="num mt-4 font-heading text-3xl font-bold">QAR 4,250</p>
          <p className="num mt-1 text-xs opacity-75">≈ PKR 325,000</p>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/20">
            <span className="block h-full w-[62%] rounded-full bg-white/90" />
          </div>
          <p className="mt-2 text-[11px] opacity-75">62% of this month&apos;s salary left</p>
        </div>
      </div>

      <div className="absolute top-14 right-0 w-44 animate-float rounded-2xl bg-white p-4 text-[#14132b] shadow-2xl [--tilt:7deg] [animation-delay:-4s] motion-reduce:animate-none">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#625f7d]">
          <SendIcon className="size-3.5" /> Sent home
        </p>
        <p className="num mt-2 font-heading text-xl font-bold">PKR 150,000</p>
        <p className="num mt-1 text-[11px] text-[#625f7d]">QAR 1,960 at 76.5</p>
        <p className="mt-3 inline-flex rounded-full bg-[#e3f6ea] px-2 py-0.5 text-[10px] font-bold text-[#0a8a3c]">Fully allocated</p>
      </div>
    </div>
  );
}
