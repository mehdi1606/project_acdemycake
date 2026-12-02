import React from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { all_routes } from '../../router/all_routes'
import { useAppSelector } from '../../../core/redux/hooks'
import PaymentBadges from '../../common/PaymentBadges'
import ExperienceSwitch from '../../../experience/ExperienceSwitch'

const Footer = () => {
    const { t } = useTranslation()
    const route = all_routes
    const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated)

    return (
        <footer className="sl-footer" style={{ position: 'relative', overflow: 'hidden' }}>
            {/* Decorative toile cover as ultra-faint footer bg */}
            <div
                style={{
                    position: 'absolute', inset: 0,
                    backgroundImage: `url(${process.env.PUBLIC_URL}/assets/img/cover/A5 cover.webp)`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center top',
                    opacity: 0.03,
                    pointerEvents: 'none',
                    zIndex: 0,
                }}
            />

            <div className="container" style={{ position: 'relative', zIndex: 1 }}>
                <div className="row row-gap-5">

                    {/* ── Brand column ── */}
                    <div className="col-lg-5">
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.5rem', flexWrap: 'wrap' }}>

                            {/* Big circular logo badge — sits beside the whole text block */}
                            <div style={{
                                width: 150, height: 150, borderRadius: '50%', flexShrink: 0,
                                background: 'rgba(197,145,44,0.07)',
                                border: '2px solid rgba(197,145,44,0.4)',
                                boxShadow: '0 0 34px rgba(197,145,44,0.16)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>
                                <img
                                    src={`${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-12.svg`}
                                    alt="SARALÖWE Academy"
                                    style={{ width: 118, height: 118, objectFit: 'contain', display: 'block' }}
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                                />
                            </div>

                            {/* Text block */}
                            <div style={{ flex: 1, minWidth: 220 }}>
                                <div className="sl-footer__brand-name">SARALÖWE</div>
                                <div className="sl-footer__brand-sub">Academy of Couture Pastry Design</div>

                                <div className="sl-footer__divider" />

                                <p className="sl-footer__description">
                                    {t('footer.descriptionLong', "The world's premier online destination for luxury cake design education. Expert-led programmes, industry-recognised certificates, and a global community of passionate pastry artists.")}
                                </p>
                                <div className="sl-footer__tagline">l'art du gâteau</div>

                                <div className="sl-footer__social">
                                    <a href="https://www.instagram.com/saracakeartist/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><i className="fa-brands fa-instagram" /></a>
                                    <a href="https://www.facebook.com/SweetcakesChezSara" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><i className="fa-brands fa-facebook-f" /></a>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Links columns ── */}
                    <div className="col-lg-7">
                        <div className="row row-gap-4">
                            <div className="col-6 col-md-4">
                                <div className="sl-footer__heading">{t('footer.learn', 'Learn')}</div>
                                <ul className="sl-footer__links">
                                    <li><Link to={route.courseList}>{t('footer.allCourses', 'All Courses')}</Link></li>
                                    <li><Link to={route.masterclass}>{t('footer.masterclasses', 'Masterclasses')}</Link></li>
                                    <li><Link to={route.instructorGrid}>{t('footer.instructors', 'Instructors')}</Link></li>
                                    <li><Link to={route.ebooks}>{t('nav.ebooks', 'Ebooks')}</Link></li>
                                    <li><Link to={route.pricingPlan}>{t('footer.pricing', 'Pricing')}</Link></li>
                                    {isAuthenticated && (
                                        <li><Link to={route.studentCertificates}>{t('footer.myCertificates', 'My Certificates')}</Link></li>
                                    )}
                                </ul>
                            </div>
                            <div className="col-6 col-md-4">
                                <div className="sl-footer__heading">{t('footer.academy', 'Academy')}</div>
                                <ul className="sl-footer__links">
                                    <li><Link to={route.about_us}>{t('footer.about', 'About Us')}</Link></li>
                                    <li><Link to={route.blogGrid}>{t('nav.community', 'Community')}</Link></li>
                                    <li><Link to={route.FAQ}>{t('footer.faq', 'FAQs')}</Link></li>
                                    <li><Link to={route.contactUs}>{t('footer.contact', 'Contact')}</Link></li>
                                </ul>
                            </div>
                            <div className="col-6 col-md-4">
                                <div className="sl-footer__heading">{t('footer.legal', 'Legal')}</div>
                                <ul className="sl-footer__links">
                                    <li><Link to={route.termsConditions}>{t('footer.termsOfUse', 'Terms of Use')}</Link></li>
                                    <li><Link to={route.privacyPolicy}>{t('footer.privacy', 'Privacy Policy')}</Link></li>
                                </ul>
                            </div>
                        </div>
                    </div>

                </div>

                {/* ── Bottom bar ── */}
                <div className="sl-footer__border" />
                <div className="d-flex flex-column align-items-center gap-4">

                    {/* Payment badges */}
                    <PaymentBadges variant="dark" />

                    {/* Desktop / Mobile experience (this device only) */}
                    <div className="sl-footer__exp">
                        <span>{t('experience.label', 'Experience')}</span>
                        <ExperienceSwitch compact />
                    </div>

                    {/* Copyright + links row */}
                    <div className="d-flex flex-column flex-md-row align-items-center justify-content-between gap-3 w-100">
                        <p className="sl-footer__copy mb-0">
                            © {new Date().getFullYear()} SARALÖWE Academy. {t('footer.allRightsReserved', 'All rights reserved.')}
                        </p>
                        <div className="sl-footer__bottom-links">
                            <Link to={route.termsConditions}>{t('footer.terms', 'Terms')}</Link>
                            <Link to={route.privacyPolicy}>{t('footer.privacy', 'Privacy')}</Link>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    )
}

export default Footer
