import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Building2,
  Sparkles,
  Camera,
  FileText,
  ClipboardCheck,
  Home,
  ArrowRight,
  ShieldCheck,
  Zap,
  Users,
  Check,
} from "lucide-react";
import { motion } from "framer-motion";

const HERO_IMG = "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?crop=entropy&cs=srgb&fm=jpg&w=1400&q=80";
const ROOM_IMG = "https://images.unsplash.com/photo-1705321963943-de94bb3f0dd3?crop=entropy&cs=srgb&fm=jpg&w=900&q=80";
const AVATAR_IMG = "https://images.pexels.com/photos/12311572/pexels-photo-12311572.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=200&w=200";

const FEATURES = [
  { icon: Camera, title: "Room-by-room photos", body: "Upload multiple photos per room with captions. Stored securely and served only to you." },
  { icon: Sparkles, title: "Gemini 3 Flash vision", body: "Real AI analysis of your photos — instant findings plus a suggested condition rating you can accept in one click." },
  { icon: ClipboardCheck, title: "Confirmable findings", body: "Every AI suggestion is editable and requires human confirmation before it lands in the report." },
  { icon: FileText, title: "Clean PDF export", body: "Server-generated inspection reports with photos, findings, and condition ratings — ready to send." },
  { icon: ShieldCheck, title: "Private by default", body: "JWT auth, per-user isolation on data and photos. Only you can see your inspections." },
  { icon: Zap, title: "AI Assistant chat", body: "Draft tenant emails, summarise inspections, or ask condition questions — grounded in your own data." },
];

const STEPS = [
  { n: "01", title: "Create the inspection", body: "Enter property, tenant, and inspection type. Draft is saved automatically." },
  { n: "02", title: "Add rooms & photos", body: "Choose from 9 room presets or add custom areas. Upload photos with captions." },
  { n: "03", title: "Analyse with AI", body: "One tap runs Gemini vision across a room's photos and drafts your findings." },
  { n: "04", title: "Review & export", body: "Confirm findings, then export a polished PDF report ready for owners or tenants." },
];

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.06, duration: 0.5, ease: "easeOut" } }),
};

export default function LandingPage() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/app" replace />;

  return (
    <div className="min-h-screen bg-white text-slate-900" data-testid="landing-page">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-lg bg-white/80 border-b border-slate-200/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" data-testid="landing-brand">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display font-semibold text-lg tracking-tight leading-none">Inspectra</div>
              <div className="text-[9px] uppercase tracking-[0.22em] font-bold text-slate-500 mt-0.5">Inspection OS</div>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-600">
            <a href="#features" className="hover:text-slate-900" data-testid="nav-link-features">Features</a>
            <a href="#how-it-works" className="hover:text-slate-900" data-testid="nav-link-how">How it works</a>
            <a href="#pricing" className="hover:text-slate-900" data-testid="nav-link-pricing">Pricing</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" data-testid="landing-signin">
              <Button variant="ghost" className="text-slate-700 hover:text-slate-900">Sign in</Button>
            </Link>
            <Link to="/register" data-testid="landing-get-started">
              <Button className="bg-sky-600 hover:bg-sky-700 text-white rounded-lg">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-grain opacity-40 pointer-events-none" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <motion.div initial="hidden" animate="visible" variants={fadeUp} className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
                <Sparkles className="h-3.5 w-3.5" /> Now with Gemini 3 Flash vision
              </div>
              <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.05]">
                Ship inspection reports<br />
                <span className="bg-gradient-to-r from-sky-600 to-teal-700 bg-clip-text text-transparent">in minutes, not hours.</span>
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Inspectra organises properties, rooms, and photos — then uses AI vision to draft findings and suggest condition ratings. You review, confirm, and export a polished PDF.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/register" data-testid="hero-cta-register">
                  <Button className="h-12 px-6 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-base">
                    Start free — no card
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Link>
                <Link to="/login" data-testid="hero-cta-signin">
                  <Button variant="outline" className="h-12 px-6 rounded-lg border-slate-300 text-slate-800">
                    I already have an account
                  </Button>
                </Link>
              </div>
              <div className="mt-8 flex items-center gap-5 text-xs text-slate-500">
                <div className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Sample data seeded</div>
                <div className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Private by default</div>
                <div className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> PDF export</div>
              </div>
            </motion.div>

            <motion.div initial="hidden" animate="visible" variants={fadeUp} custom={1} className="lg:col-span-6">
              <div className="relative">
                <div className="absolute -inset-4 bg-gradient-to-br from-sky-100 to-teal-100 rounded-3xl blur-2xl opacity-60" />
                <div className="relative bg-white rounded-2xl border border-slate-200 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.25)] overflow-hidden">
                  <img src={HERO_IMG} alt="Property exterior" className="w-full h-64 sm:h-80 object-cover" />
                  <div className="p-5 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-500 to-teal-600 grid place-items-center text-white">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-sky-700">AI Analysis · Exterior</div>
                        <div className="text-sm font-medium text-slate-900 truncate">Suggested condition: <span className="text-emerald-700">Good</span></div>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                      <li className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sky-600 flex-shrink-0" /> Modern white facade shows no visible cracking or weathering.</li>
                      <li className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sky-600 flex-shrink-0" /> Glass balustrades appear intact and properly aligned.</li>
                      <li className="flex items-start gap-2"><span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sky-600 flex-shrink-0" /> Windows and doors in good condition, no visible damage.</li>
                    </ul>
                  </div>
                </div>
                {/* Floating card */}
                <div className="hidden sm:block absolute -bottom-6 -right-6 bg-white rounded-xl border border-slate-200 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)] p-4 w-48">
                  <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500">This month</div>
                  <div className="mt-1 font-display text-2xl font-semibold text-slate-900">14 reports</div>
                  <div className="mt-1 text-xs text-emerald-700 font-medium">+63% vs last month</div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <section className="border-y border-slate-200 bg-slate-50/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-xs uppercase tracking-[0.2em] font-bold text-slate-500">
          <span>Property Managers</span>
          <span className="text-slate-300">·</span>
          <span>Real Estate Agents</span>
          <span className="text-slate-300">·</span>
          <span>Landlords</span>
          <span className="text-slate-300">·</span>
          <span>Professional Inspectors</span>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
        <div className="max-w-2xl">
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-sky-700">Features</div>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight">
            Everything you need for a defensible condition report.
          </h2>
          <p className="mt-3 text-slate-600">
            Purpose-built for entry, routine, and exit inspections — with an AI layer that speeds up the boring parts.
          </p>
        </div>

        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-50px" }}
              variants={fadeUp}
              custom={i}
              className="bg-white rounded-xl border border-slate-200/70 p-6 card-shadow card-shadow-hover"
              data-testid={`feature-${i}`}
            >
              <div className="h-10 w-10 rounded-lg bg-sky-50 text-sky-700 grid place-items-center">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-medium text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Split showcase */}
      <section className="bg-slate-900 text-white overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] font-bold text-teal-300">AI-assisted</div>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight">
                Photo in, findings out.
              </h2>
              <p className="mt-4 text-slate-300 leading-relaxed max-w-lg">
                Snap the room, tap <em>Analyse</em>, and Gemini 3 Flash drafts specific, professional findings plus a suggested condition rating. Every finding stays a <strong>suggestion</strong> until you confirm it — so the report is always yours.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
                <li className="flex items-start gap-3"><Check className="h-4 w-4 mt-0.5 text-teal-300 flex-shrink-0" /> Handles 1–6 photos per room in a single pass</li>
                <li className="flex items-start gap-3"><Check className="h-4 w-4 mt-0.5 text-teal-300 flex-shrink-0" /> Suggested condition (Good / Fair / Poor / Requires Attention)</li>
                <li className="flex items-start gap-3"><Check className="h-4 w-4 mt-0.5 text-teal-300 flex-shrink-0" /> Every AI finding is editable and human-confirmed before export</li>
              </ul>
            </div>
            <div className="relative">
              <div className="absolute -inset-6 bg-gradient-to-tr from-sky-500/20 to-teal-500/20 blur-3xl rounded-full" />
              <div className="relative grid grid-cols-2 gap-4">
                <img src={ROOM_IMG} alt="Living room" className="rounded-xl h-40 sm:h-52 object-cover w-full" />
                <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-5">
                  <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-teal-300">Confirmed</div>
                  <div className="mt-2 text-sm space-y-2">
                    <div className="flex items-start gap-2"><Check className="h-3.5 w-3.5 mt-1 text-emerald-400" /> Minor scuff marks on baseboard near door.</div>
                    <div className="flex items-start gap-2"><Check className="h-3.5 w-3.5 mt-1 text-emerald-400" /> Skirting freshly painted; no visible defects.</div>
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-5 col-span-2">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-gradient-to-br from-sky-500 to-teal-500 grid place-items-center">
                      <Sparkles className="h-3.5 w-3.5" />
                    </div>
                    <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-300">Inspector Assistant</div>
                  </div>
                  <p className="mt-3 text-sm text-slate-200 leading-relaxed">
                    &ldquo;Draft a friendly follow-up email to the tenant summarising the two minor issues from today&rsquo;s inspection.&rdquo;
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
        <div className="max-w-2xl">
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-sky-700">How it works</div>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight">Four steps to a delivered report.</h2>
        </div>
        <div className="mt-12 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((s, i) => (
            <div key={s.n} className="bg-white rounded-xl border border-slate-200/70 p-6 card-shadow" data-testid={`step-${i}`}>
              <div className="font-display text-4xl font-semibold text-sky-600/90 tracking-tight">{s.n}</div>
              <h3 className="mt-2 font-display text-lg font-medium text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonial */}
      <section className="bg-slate-50/60 border-y border-slate-200">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20 text-center">
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Trusted by inspectors</div>
          <blockquote className="mt-4 font-display text-2xl sm:text-3xl font-medium text-slate-900 tracking-tight leading-snug">
            &ldquo;What used to take me two hours in a spreadsheet now takes 20 minutes on site. The AI drafts findings I&rsquo;d actually write myself — and the PDF export is client-ready.&rdquo;
          </blockquote>
          <div className="mt-6 flex items-center justify-center gap-3">
            <img src={AVATAR_IMG} alt="Sam Reyes" className="h-10 w-10 rounded-full object-cover" />
            <div className="text-left">
              <div className="text-sm font-medium text-slate-900">Sam Reyes</div>
              <div className="text-xs text-slate-500">Senior Property Manager, Fitzroy Realty</div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing (simple free-forever CTA) */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
        <div className="grid lg:grid-cols-2 gap-8 items-center">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] font-bold text-teal-700">Pricing</div>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold tracking-tight">Free while in beta.</h2>
            <p className="mt-3 text-slate-600 leading-relaxed max-w-lg">
              We&rsquo;re rolling out to inspectors during our beta. Sign up now and lock in your workspace — including the AI Assistant — before we introduce paid plans.
            </p>
            <div className="mt-6 flex gap-3">
              <Link to="/register" data-testid="pricing-cta-register">
                <Button className="h-12 px-6 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-base">
                  Create your workspace
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/70 card-shadow p-8">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-sky-700">Beta plan</div>
                <div className="mt-1 font-display text-3xl font-semibold text-slate-900">$0</div>
                <div className="text-xs text-slate-500">per user / month</div>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-500 to-teal-600 grid place-items-center text-white">
                <Home className="h-6 w-6" />
              </div>
            </div>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" /> Unlimited inspections during beta</li>
              <li className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" /> Photo uploads (10 MB per photo)</li>
              <li className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" /> Gemini 3 Flash AI vision & Assistant chat</li>
              <li className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" /> PDF report export</li>
              <li className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" /> Private, per-user data isolation</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pb-20 lg:pb-28">
        <div className="relative rounded-3xl bg-slate-900 text-white overflow-hidden p-10 lg:p-14">
          <div className="absolute inset-0 bg-grain opacity-30" />
          <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">Ready to run a smarter inspection?</h2>
              <p className="mt-2 text-slate-300 max-w-xl">Set up your workspace in under a minute. Sample inspection included.</p>
            </div>
            <Link to="/register" data-testid="footer-cta-register">
              <Button className="h-12 px-6 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-base">
                Get started — free
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div className="font-display font-semibold text-slate-900">Inspectra</div>
          </div>
          <div className="text-xs text-slate-500">
            © {new Date().getFullYear()} Inspectra · AI-assisted property inspections
          </div>
        </div>
      </footer>
    </div>
  );
}
