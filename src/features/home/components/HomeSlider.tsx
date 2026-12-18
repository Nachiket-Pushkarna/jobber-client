import { FC, ReactElement, useEffect, useState } from 'react';
import brandDesignMedium from 'src/assets/home-carousel/brand-design-1280.webp';
import brandDesignWide from 'src/assets/home-carousel/brand-design-2048.webp';
import brandDesignMobile from 'src/assets/home-carousel/brand-design-mobile.webp';
import businessStrategyMedium from 'src/assets/home-carousel/business-strategy-1280.webp';
import businessStrategyWide from 'src/assets/home-carousel/business-strategy-2048.webp';
import businessStrategyMobile from 'src/assets/home-carousel/business-strategy-mobile.webp';
import videoProductionMedium from 'src/assets/home-carousel/video-production-1280.webp';
import videoProductionWide from 'src/assets/home-carousel/video-production-2048.webp';
import videoProductionMobile from 'src/assets/home-carousel/video-production-mobile.webp';
import webDevelopmentMedium from 'src/assets/home-carousel/web-development-1280.webp';
import webDevelopmentWide from 'src/assets/home-carousel/web-development-2048.webp';
import webDevelopmentMobile from 'src/assets/home-carousel/web-development-mobile.webp';
import { sliderImagesText } from 'src/shared/utils/static-data';

const slides = [
  { medium: webDevelopmentMedium, wide: webDevelopmentWide, mobile: webDevelopmentMobile },
  { medium: brandDesignMedium, wide: brandDesignWide, mobile: brandDesignMobile },
  { medium: videoProductionMedium, wide: videoProductionWide, mobile: videoProductionMobile },
  { medium: businessStrategyMedium, wide: businessStrategyWide, mobile: businessStrategyMobile }
];

const desktopSizes = '(min-width: 1536px) 1488px, (min-width: 1280px) 1232px, (min-width: 1024px) calc(100vw - 48px), (min-width: 768px) calc(100vw - 96px), calc(100vw - 48px)';

const HomeSlider: FC = (): ReactElement => {
  const [slideIndex, setSlideIndex] = useState(0);
  const image = slides[slideIndex];
  const { header, subHeader } = sliderImagesText[slideIndex];

  useEffect(() => {
    const timeInterval = window.setInterval(() => {
      setSlideIndex((currentIndex) => (currentIndex + 1) % slides.length);
    }, 4000);

    return () => window.clearInterval(timeInterval);
  }, []);

  return (
    <section
      aria-label="Featured services"
      className="relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl bg-slate-950 text-white sm:min-h-[clamp(19rem,30vw,25rem)]"
    >
      <div className="relative h-[clamp(12rem,55vw,17rem)] w-full shrink-0 sm:absolute sm:inset-0 sm:h-full">
        <picture className="block h-full w-full">
          <source media="(max-width: 639px)" srcSet={image.mobile} />
          <img
            src={image.wide}
            srcSet={`${image.medium} 1280w, ${image.wide} 2048w`}
            sizes={desktopSizes}
            alt=""
            decoding="async"
            className="h-full w-full object-cover object-[50%_38%] sm:object-[68%_38%]"
          />
        </picture>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/10 via-35% to-transparent sm:bg-gradient-to-r sm:from-slate-950/90 sm:via-slate-950/40 sm:via-[42%] sm:to-[75%]"
        />
      </div>
      <div className="relative flex min-h-28 flex-1 flex-col justify-center px-5 py-3 sm:min-h-0 sm:max-w-[54%] sm:px-8 sm:py-8 lg:px-12">
        <h2 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl">{header}</h2>
        <p className="mt-2 text-sm font-medium text-slate-200 sm:text-base lg:text-lg">{subHeader}</p>
      </div>
      <div aria-hidden="true" className="relative flex gap-3 px-5 pb-4 sm:px-8 sm:pb-6 lg:px-12">
        {slides.map((slide, index) => (
          <span key={slide.wide} className={`h-2 w-2 rounded-full ${slideIndex === index ? 'bg-sky-400' : 'bg-white/50'}`} />
        ))}
      </div>
    </section>
  );
};

export default HomeSlider;
