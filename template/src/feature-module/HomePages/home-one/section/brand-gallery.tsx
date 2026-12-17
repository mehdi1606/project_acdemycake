/**
 * BrandGallery — SARALÖWE Academy
 * "A World of Couture Identity" — a horizontal-scroll showcase of the academy's
 * couture cake creations. Scrolls horizontally (snap + arrow controls) so each
 * piece is presented like a gallery wall, flowing on from the "How It Works"
 * journey that precedes it (same dark burgundy world).
 */
import React, { useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { all_routes } from '../../../router/all_routes'
import { useTranslation } from 'react-i18next'
import { uiLang } from '../../../../utils/uiLocale'

const BrandGallery = () => {
    const { t, i18n } = useTranslation()
    const route = all_routes
    const lang = uiLang(i18n.language)
    const scrollerRef = useRef<HTMLDivElement>(null)
    const pausedRef = useRef(false)   // pause auto-scroll while hovering

    // Header (AR / FR / EN)
    const header = lang === 'ar'
        ? {
            ornament: 'الأتيليه',
            title: 'عالم من الكوتور والباتيسري الراقية',
            description: 'من الإبداعات الفنية الحائزة على الجوائز إلى الدورات والماستر كلاس الاحترافية، اكتشفوا عالم SARALÖWE حيث يلتقي الفن، العلم، والتعليم في تجربة استثنائية واحدة.',
        }
        : lang === 'fr'
        ? {
            ornament: 'L’Atelier',
            title: 'Un univers de haute couture et de pâtisserie fine',
            description: 'Des créations artistiques primées aux cours et masterclasses professionnels, découvrez l’univers SARALÖWE, là où l’art, la science et la transmission se rencontrent dans une expérience d’exception.',
        }
        : {
            ornament: 'The Atelier',
            title: 'A World of Couture & Fine Patisserie',
            description: 'From award-winning artistic creations to professional courses and masterclasses, discover the world of SARALÖWE — where art, science, and education meet in one extraordinary experience.',
        }

    // Couture cake showcase — scrolls horizontally.
    const cakeItems = [
        { src: 'cake/1.png',  caption: t('brandGallery.signatureRibbon', 'Signature Creation') },
        { src: 'cake/2.png',  caption: t('brandGallery.goldSeal', 'Artistry') },
        { src: 'cake/3.png',  caption: t('brandGallery.toileBag', 'Couture Design') },
        { src: 'cake/4.png',  caption: t('brandGallery.stationery', 'Hand-Crafted') },
        { src: 'cake/5.png',  caption: t('brandGallery.thankYouCards', 'Fine Detail') },
        { src: 'cake/6.png',  caption: t('brandGallery.stickerCollection', 'The Masterpiece') },
        { src: 'cake/7.png',  caption: t('brandGallery.sugarArt', 'Sugar Artistry') },
        { src: 'cake/8.png',  caption: t('brandGallery.atelier', 'Atelier Finish') },
        { src: 'cake/9.png',  caption: t('brandGallery.elegance', 'Timeless Elegance') },
        { src: 'cake/10.png', caption: t('brandGallery.couture', 'Couture Craft') },
    ]

    const scrollBy = (dir: number) => {
        const el = scrollerRef.current
        if (!el) return
        // Scroll by roughly one card-and-a-half for a pleasing step.
        el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.8, 520), behavior: 'smooth' })
    }

    // Continuous auto-scroll. The cards are rendered twice, so when we pass the end
    // of the first set we jump back by exactly one set width → a seamless loop.
    useEffect(() => {
        const el = scrollerRef.current
        if (!el) return
        let raf = 0
        let wrap = 0   // exact width of one card set (left offset of the first duplicate)
        const SPEED = 0.5 // px per frame (~30px/s) — slow, elegant drift
        const tick = () => {
            if (wrap === 0) {
                const firstDup = el.children[cakeItems.length] as HTMLElement | undefined
                wrap = firstDup ? firstDup.offsetLeft : el.scrollWidth / 2
            }
            if (!pausedRef.current && wrap > 0) {
                el.scrollLeft += SPEED
                if (el.scrollLeft >= wrap) el.scrollLeft -= wrap
            }
            raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
        <section className="sl-section sl-section--burg" style={{ position: 'relative', overflow: 'hidden' }}>
            <style>{`
              .sl-hscroll {
                display: flex;
                gap: 1.25rem;
                overflow-x: auto;
                padding: 0.5rem 0 1.25rem;
                -webkit-overflow-scrolling: touch;
                scrollbar-width: none;          /* Firefox */
              }
              .sl-hscroll::-webkit-scrollbar { display: none; }   /* WebKit */
              .sl-hscroll__card {
                flex: 0 0 auto;
                width: clamp(220px, 30vw, 340px);
                height: clamp(300px, 40vw, 440px);
                scroll-snap-align: start;
                position: relative;
                overflow: hidden;
                border: 1px solid rgba(197,145,44,0.18);
                cursor: pointer;
              }
              .sl-hscroll__card img {
                width: 100%; height: 100%;
                object-fit: cover; display: block;
                transition: transform 0.8s cubic-bezier(0.25,0.46,0.45,0.94);
              }
              .sl-hscroll__card:hover img { transform: scale(1.06); }
              .sl-hscroll__cap {
                position: absolute; left: 0; right: 0; bottom: 0;
                padding: 2.4rem 1.1rem 1rem;
                background: linear-gradient(to top, rgba(34,8,16,0.85), transparent);
                color: var(--sl-ivory);
                font-family: var(--sl-font-display);
                font-size: 0.95rem; letter-spacing: 0.04em;
                opacity: 0; transform: translateY(8px);
                transition: opacity 0.4s ease, transform 0.4s ease;
              }
              .sl-hscroll__card:hover .sl-hscroll__cap,
              .sl-hscroll__card:focus-within .sl-hscroll__cap { opacity: 1; transform: translateY(0); }
              /* Touch screens have no hover: always show the caption */
              @media (hover: none) {
                .sl-hscroll__cap { opacity: 1; transform: none; }
              }
              .sl-hscroll__card::after {
                content: '';
                position: absolute; top: 0.6rem; right: 0.6rem;
                width: 1.4rem; height: 1.4rem;
                border-top: 1px solid var(--sl-gold);
                border-right: 1px solid var(--sl-gold);
                opacity: 0.55;
              }
              .sl-hscroll-nav {
                width: 46px; height: 46px; border-radius: 50%;
                border: 1px solid rgba(197,145,44,0.4);
                background: rgba(197,145,44,0.08);
                color: var(--sl-gold);
                display: flex; align-items: center; justify-content: center;
                cursor: pointer; transition: all 0.25s ease;
                font-size: 1.1rem;
              }
              .sl-hscroll-nav:hover { background: var(--sl-gold); color: #2A0E18; }
              [dir="rtl"] .sl-hscroll { direction: ltr; }   /* keep scroll direction natural */
            `}</style>

            <div className="container" style={{ position: 'relative', zIndex: 1 }}>
                {/* Header */}
                <div className="sl-section__header center" data-aos="fade-up" data-aos-duration="800">
                    <div className="sl-ornament justify-content-center">
                        <span className="sl-script" style={{ fontSize: '1.8rem', color: 'var(--sl-gold)' }}>
                            {header.ornament}
                        </span>
                    </div>
                    <h2 className="light" style={{ marginTop: '0.5rem' }}>{header.title}</h2>
                    <p className="light" style={{ maxWidth: 620, margin: '0 auto' }}>
                        {header.description}
                    </p>
                </div>

                {/* Scroll controls */}
                <div className="d-flex justify-content-between align-items-center mb-3">
                    <span style={{
                        fontFamily: 'var(--sl-font-body)', fontSize: '0.7rem',
                        letterSpacing: '0.18em', textTransform: 'uppercase',
                        color: 'rgba(245,218,223,0.45)',
                    }}>
                        <i className="isax isax-mouse-circle me-1" />
                        {t('brandGallery.scrollHint', 'Scroll to explore')}
                    </span>
                    <div className="d-flex gap-2">
                        <button type="button" className="sl-hscroll-nav" aria-label="Previous" onClick={() => scrollBy(-1)}>
                            <i className="isax isax-arrow-left-2" />
                        </button>
                        <button type="button" className="sl-hscroll-nav" aria-label="Next" onClick={() => scrollBy(1)}>
                            <i className="isax isax-arrow-right-1" />
                        </button>
                    </div>
                </div>

                {/* Horizontal scroller — cards rendered twice for a seamless auto-scroll loop */}
                <div
                    className="sl-hscroll"
                    ref={scrollerRef}
                    data-aos="fade-up"
                    data-aos-duration="800"
                    onMouseEnter={() => { pausedRef.current = true }}
                    onMouseLeave={() => { pausedRef.current = false }}
                >
                    {[...cakeItems, ...cakeItems].map((item, i) => (
                        <div className="sl-hscroll__card" key={i}>
                            <img
                                src={`${process.env.PUBLIC_URL}/assets/img/${item.src}`}
                                alt={item.caption}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => { (e.target as HTMLImageElement).parentElement!.style.display = 'none' }}
                            />
                            <div className="sl-hscroll__cap">{item.caption}</div>
                        </div>
                    ))}
                </div>

                {/* CTA */}
                <div className="text-center mt-5" data-aos="fade-up" data-aos-delay="200" data-aos-duration="700">
                    <Link to={route.courseList} className="sl-btn-gold">
                        {t('brandGallery.discoverProgrammes', 'Discover Our Programmes')} <i className="isax isax-arrow-right-1" />
                    </Link>
                </div>
            </div>
        </section>
    )
}

export default BrandGallery
