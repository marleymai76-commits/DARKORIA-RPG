/**
 * Banner pintado dos menus (varredura completa pedida pelo dono em
 * 2026-12-28: olhar TODOS os menus e modernizar onde ainda estiver
 * antigo, só texto e ícone). Arte oficial já no ar, com respiração
 * suave e véu escuro para o título ler bem no celular.
 */
export function PaintedMenuBanner({
  image,
  title,
  subtitle,
  accentColor = '#F5D67B',
  className = '',
}: {
  image: string;
  title: string;
  subtitle?: string;
  accentColor?: string;
  className?: string;
}) {
  return (
    <div
      data-painted-menu-banner=""
      className={`relative overflow-hidden rounded-2xl border ${className}`}
      style={{
        borderColor: `${accentColor}55`,
        boxShadow: `0 14px 36px rgba(0,0,0,0.55), 0 0 22px ${accentColor}26`,
      }}
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading="lazy"
        className="animate-darkoria-alive-hero absolute inset-0 h-full w-full select-none object-cover object-[50%_32%] brightness-[1.08] saturate-[1.08]"
      />
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(to top, rgba(6,4,11,0.92) 0%, rgba(6,4,11,0.35) 55%, transparent), radial-gradient(circle at 82% 18%, ${accentColor}38, transparent 55%)`,
        }}
        aria-hidden="true"
      />
      <div className="relative flex min-h-[104px] flex-col justify-end p-4 sm:min-h-[124px]">
        <p className="font-display text-lg font-extrabold leading-tight text-amber-50 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-xl">
          {title}
        </p>
        {subtitle && (
          <p className="pt-0.5 text-[11px] font-semibold text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
