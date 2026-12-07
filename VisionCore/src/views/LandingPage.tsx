import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CalendarPlus, Clock, Eye, Glasses, MessageCircleMore, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { CatalogBrowser, type CatalogItem } from '@/modules/catalog';
import { BookingModal } from '@/modules/appointments';
import { ChatWidget } from '@/modules/chat';

const DEFAULT_TIMEZONE = 'America/Mexico_City';
const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Pulsación larga sobre el logotipo del pie de página → acceso del personal. */
const LONG_PRESS_MS = 700;

type Hours = Array<{ open: string; close: string } | null>;

/** Agrupa días seguidos con el mismo horario: "Lunes a viernes · 09:00 – 19:00". Empieza en lunes. */
function groupHours(hours: Hours): Array<{ label: string; value: string }> {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const text = (d: number) => { const h = hours[d]; return h ? `${h.open} – ${h.close}` : 'Cerrado'; };
  const groups: Array<{ from: number; to: number; value: string }> = [];
  for (const d of order) {
    const last = groups.at(-1);
    if (last && last.value === text(d)) last.to = d;
    else groups.push({ from: d, to: d, value: text(d) });
  }
  return groups.map(g => ({
    label: g.from === g.to ? DAY_NAMES[g.from]! : `${DAY_NAMES[g.from]} a ${DAY_NAMES[g.to]!.toLowerCase()}`,
    value: g.value,
  }));
}

/** Logotipo del pie: doble clic o pulsación larga llevan, sin anunciarlo, al acceso del personal. */
function FooterLogo({ name }: { name: string }) {
  const navigate = useNavigate();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const start = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clear();
    timer.current = setTimeout(() => navigate('/acceso'), LONG_PRESS_MS);
  };
  useEffect(() => clear, []);
  return (
    <div className="flex items-center gap-2.5 select-none" onDoubleClick={() => navigate('/acceso')}
      onPointerDown={start} onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear}
      onContextMenu={e => e.preventDefault()} style={{ WebkitTouchCallout: 'none' }}>
      <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center"><Eye size={18} aria-hidden="true" /></span>
      <span className="font-black text-slate-900 dark:text-white">{name}</span>
    </div>
  );
}

const HERO_ART = [
  { src: '/catalogo/aviador-dorado.svg', alt: 'Armazón aviador dorado', className: 'left-0 top-6 w-[58%] -rotate-3' },
  { src: '/catalogo/cat-eye-rojo.svg', alt: 'Armazón cat-eye rojo', className: 'right-0 top-0 w-[50%] rotate-3' },
  { src: '/catalogo/redondo-carey.svg', alt: 'Armazón redondo carey', className: 'left-[18%] bottom-0 w-[60%] rotate-1' },
];

/**
 * Página pública de la óptica (sin cuenta): catálogo, cita en línea y chat
 * flotante. No muestra ningún acceso para el personal.
 */
export function LandingPage() {
  const { clinic } = useAuth();
  const { mode, toggleMode } = useTheme();
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingReason, setBookingReason] = useState<string | undefined>(undefined);
  const [chatOpen, setChatOpen] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  const name = clinic?.name ?? 'Óptica';
  const hours = clinic?.businessHours ?? null;

  useEffect(() => {
    document.title = `${name} · Lentes, armazones y examen de la vista`;
    return () => { document.title = 'VisionCore Lite'; };
  }, [name]);

  // Enlaces como /#catalogo (p. ej. "Ver página pública" del panel): la sección existe hasta que React pinta.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, []);

  const openBooking = useCallback((reason?: string) => { setBookingReason(reason); setBookingOpen(true); }, []);
  const ask = useCallback((item: CatalogItem) => {
    setQuestion(`Hola, ¿me dan más informes del modelo “${item.name}”?`);
    setChatOpen(true);
  }, []);

  const nav = [
    { href: '#catalogo', label: 'Catálogo' },
    { href: '#citas', label: 'Citas' },
    { href: '#horario', label: 'Horario' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 scroll-smooth">
      <header className="sticky top-0 z-30 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur border-b border-slate-100 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4">
          <a href="#inicio" className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-lg shadow-primary/30"><Eye size={18} aria-hidden="true" /></span>
            <span className="font-black truncate">{name}</span>
          </a>
          <nav aria-label="Secciones" className="hidden md:flex items-center gap-1 ml-6">
            {nav.map(n => (
              <a key={n.href} href={n.href} className="px-3 py-2 rounded-xl text-sm font-semibold text-slate-500 hover:text-primary hover:bg-white dark:hover:bg-slate-900 transition-colors">{n.label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={toggleMode} aria-label={mode === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro'}
              className="p-2 rounded-xl text-slate-500 hover:bg-white dark:hover:bg-slate-900">
              {mode === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => openBooking()}
              className="bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform">
              <CalendarPlus size={16} aria-hidden="true" /> <span className="hidden sm:inline">Agendar cita</span><span className="sm:hidden">Cita</span>
            </button>
          </div>
        </div>
      </header>

      <main id="inicio">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 md:pt-20 md:pb-24 grid md:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-primary bg-primary/10 px-3 py-1.5 rounded-full">
              <Sparkles size={14} aria-hidden="true" /> Examen de la vista · Armazones · Micas
            </span>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.05]">
              Ve mejor.<br /><span className="text-primary">Luce como tú.</span>
            </h1>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-md">
              En {name} revisamos tu vista y te ayudamos a elegir armazón y micas a tu medida. Aparta tu cita en minutos o pregúntanos por chat.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => openBooking()}
                className="bg-primary text-white px-6 py-3.5 rounded-2xl font-bold flex items-center gap-2 shadow-xl shadow-primary/25 hover:scale-[1.03] active:scale-95 transition-transform">
                <CalendarCheck size={18} aria-hidden="true" /> Agendar cita
              </button>
              <a href="#catalogo" className="px-6 py-3.5 rounded-2xl font-bold flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-primary/50 hover:text-primary transition-colors">
                Ver catálogo <ArrowRight size={18} aria-hidden="true" />
              </a>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500 dark:text-slate-400">
              <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-500" aria-hidden="true" /> Optometristas certificados</li>
              <li className="flex items-center gap-2"><MessageCircleMore size={16} className="text-primary" aria-hidden="true" /> Te respondemos por chat</li>
            </ul>
          </div>
          <div className="relative h-72 sm:h-96" aria-hidden="true">
            <div className="absolute inset-6 rounded-[3rem] bg-gradient-to-br from-primary/15 via-sky-200/20 to-transparent dark:from-primary/25 dark:via-sky-900/10 blur-2xl" />
            {HERO_ART.map(a => (
              <img key={a.src} src={a.src} alt="" className={cn('absolute rounded-3xl shadow-xl shadow-slate-300/40 dark:shadow-none border border-white dark:border-slate-800 dark:brightness-[.93]', a.className)} />
            ))}
          </div>
        </section>

        <section id="catalogo" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-black text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5"><Glasses size={14} aria-hidden="true" /> Catálogo</p>
              <h2 className="text-3xl font-black tracking-tight">Modelos, colores y precios</h2>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Ven a probártelos o pregúntanos por chat si tenemos tu color.</p>
            </div>
          </div>
          <CatalogBrowser onAsk={ask} onBook={item => openBooking(`Probarme el modelo ${item.name}`)} />
        </section>

        <section id="citas" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <div className="grid lg:grid-cols-[1.3fr_1fr] gap-6">
            <div className="rounded-[2.5rem] bg-primary text-white p-8 sm:p-10 space-y-6 shadow-2xl shadow-primary/25 relative overflow-hidden">
              <div aria-hidden="true" className="absolute -right-16 -bottom-16 w-64 h-64 rounded-full bg-white/10" />
              <h2 className="text-3xl font-black tracking-tight relative">Agenda tu cita en minutos</h2>
              <ol className="space-y-3 relative">
                {['Elige el día y uno de los horarios libres.', 'Déjanos tu nombre y teléfono.', 'Te llamamos para confirmar. ¡Listo!'].map((step, i) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-full bg-white text-primary font-black text-sm flex items-center justify-center shrink-0">{i + 1}</span>
                    <span className="text-white/90 pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-3 relative">
                <button type="button" onClick={() => openBooking()} className="bg-white text-primary px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:scale-[1.03] active:scale-95 transition-transform">
                  <CalendarCheck size={18} aria-hidden="true" /> Ver horarios libres
                </button>
                <button type="button" onClick={() => setChatOpen(true)} className="px-6 py-3 rounded-2xl font-bold flex items-center gap-2 bg-white/15 hover:bg-white/25 transition-colors">
                  <MessageCircleMore size={18} aria-hidden="true" /> Prefiero preguntar
                </button>
              </div>
            </div>
            <div id="horario" className="scroll-mt-20 rounded-[2.5rem] bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-8 space-y-5">
              <h2 className="text-xl font-black flex items-center gap-2"><Clock size={20} className="text-primary" aria-hidden="true" /> Horario de atención</h2>
              {hours ? (
                <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                  {groupHours(hours).map(g => (
                    <div key={g.label} className="flex items-center justify-between py-3 text-sm">
                      <dt className="font-semibold text-slate-600 dark:text-slate-300">{g.label}</dt>
                      <dd className={cn('font-bold tabular-nums', g.value === 'Cerrado' ? 'text-slate-400' : 'text-slate-900 dark:text-white')}>{g.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">Escríbenos por chat y te compartimos nuestro horario.</p>
              )}
              <p className="text-xs text-slate-400">Las citas en línea quedan pendientes hasta que te confirmemos por teléfono.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-100 dark:border-slate-800 mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-28 sm:pb-10">
          <FooterLogo name={name} />
          <nav aria-label="Pie de página" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-500">
            <a href="#catalogo" className="hover:text-primary">Catálogo</a>
            <button type="button" onClick={() => openBooking()} className="hover:text-primary">Agendar cita</button>
            <button type="button" onClick={() => setChatOpen(true)} className="hover:text-primary">Chat</button>
          </nav>
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} {name}</p>
        </div>
      </footer>

      <ChatWidget open={chatOpen} onOpenChange={setChatOpen} clinicName={clinic?.name ?? null} question={question} onQuestionDone={() => setQuestion(null)} />
      <BookingModal isOpen={bookingOpen} onClose={() => setBookingOpen(false)} timezone={clinic?.timezone ?? DEFAULT_TIMEZONE}
        weeklyHours={hours ?? undefined} clinicName={clinic?.name} initialReason={bookingReason} onOpenChat={() => setChatOpen(true)} />
    </div>
  );
}
