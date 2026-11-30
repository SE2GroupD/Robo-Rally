import hero from '../../../assets/hero.png';

/** Uses the existing game artwork, cropped around its logo rather than showing the background as a rectangle. */
export function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <div
      role="presentation"
      className={`relative aspect-[5/1] overflow-hidden drop-shadow-[0_5px_12px_rgba(0,0,0,0.65)] ${className}`}
      style={{ clipPath: 'polygon(3% 17%, 48% 17%, 51% 30%, 98% 30%, 96% 99%, 53% 99%, 51% 89%, 4% 89%)' }}
    >
      <img src={hero} alt="Robo Rally" className="absolute left-0 top-0 h-auto w-full max-w-none" />
    </div>
  );
}
