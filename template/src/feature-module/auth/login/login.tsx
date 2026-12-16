import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { all_routes } from "../../router/all_routes";
import { useAppDispatch, useAppSelector } from "../../../core/redux/hooks";
import { login, clearError } from "../../../core/redux/authSlice";
import { authService } from "../../../services/api/auth.service";
import { Spin, Alert, App } from "antd";
import LanguageSwitcher from "../../../i18n/LanguageSwitcher";
import AuthCakeArt from "./AuthCakeArt";
import "./login.css";

type PasswordField = "password" | "confirmPassword";

interface LocationState {
  registrationSuccess?: boolean;
  email?: string;
  from?: string | { pathname?: string; search?: string; hash?: string };
  reason?: LoginReason;
}

type LoginReason = "book" | "enroll" | "wishlist" | "checkout" | "subscribe";

/** Internal path the user was sent to login from (guards pass `{ from }`), or null. */
const getRedirectFrom = (state: LocationState | null | undefined): string | null => {
  const from = state?.from;
  let path: string | undefined;
  if (typeof from === "string") path = from;
  else if (from && typeof from.pathname === "string") {
    path = `${from.pathname}${from.search || ""}${from.hash || ""}`;
  }
  // Only same-app paths: must start with a single '/' (reject '//host' and absolute URLs).
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  if (path === all_routes.login) return null;
  return path;
};

interface FieldErrors {
  email?: string;
  password?: string;
}

/* ── Floating gold particle ── */
const Particle: React.FC<{ style: React.CSSProperties }> = ({ style }) => (
  <div className="sl-auth__particle" style={style} />
);

const Login = () => {
  const { t } = useTranslation();
  const { message } = App.useApp();

  const [passwordVisibility, setPasswordVisibility] = useState({
    password: false,
    confirmPassword: false,
  });

  const [formData, setFormData] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [rememberMe, setRememberMe] = useState(false);
  const [showVerificationAlert, setShowVerificationAlert] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LocationState;
  const { isLoading, error, errorCode, isAuthenticated, user } = useAppSelector((state) => state.auth);
  const route = all_routes;
  // Captured once: the registration-success effect below clears location.state.
  const [redirectFrom] = useState<string | null>(() => getRedirectFrom(locationState));
  const [redirectReason] = useState<LoginReason | undefined>(() => locationState?.reason);

  const reasonSubtitles: Record<LoginReason, string> = {
    book: t('auth.login.reason.book', "Sign in or create a free account to book your place — you'll come right back."),
    enroll: t('auth.login.reason.enroll', "Sign in or create a free account to enrol in this course — you'll come right back."),
    wishlist: t('auth.login.reason.wishlist', "Sign in or create a free account to save this to your wishlist — you'll come right back."),
    checkout: t('auth.login.reason.checkout', "Sign in or create a free account to complete your order — your cart is kept."),
    subscribe: t('auth.login.reason.subscribe', "Sign in or create a free account to start your Premium membership — you'll come right back."),
  };
  const continueSubtitle = (redirectReason && reasonSubtitles[redirectReason])
    || t('auth.login.reason.default', "Sign in or create a free account — you'll come right back to where you were.");

  useEffect(() => {
    if (locationState?.registrationSuccess) {
      setShowVerificationAlert(true);
      if (locationState.email) {
        setRegisteredEmail(locationState.email);
        setFormData((prev) => ({ ...prev, email: locationState.email || "" }));
      }
      navigate(location.pathname, { replace: true });
    }
  }, [locationState, navigate, location.pathname]);

  useEffect(() => { dispatch(clearError()); }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated && user) {
      if (redirectFrom) navigate(redirectFrom, { replace: true });
      else if (user.role === "ADMIN") navigate(route.adminDashboard);
      else if (user.role === "INSTRUCTOR") navigate(route.instructorDashboard);
      else if (user.role === "BRAND") navigate(route.brandSpace);
      else navigate(route.studentDashboard);
    }
  }, [isAuthenticated, user, navigate, route, redirectFrom]);

  const togglePasswordVisibility = (field: PasswordField) => {
    setPasswordVisibility((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name as keyof FieldErrors]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
    if (error) dispatch(clearError());
  };

  const validateField = (name: string, value: string): string | undefined => {
    if (name === "email") {
      if (!value.trim()) return t('auth.errors.emailRequired', 'Email is required.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return t('auth.errors.emailInvalid', 'Please enter a valid email address (e.g. name@example.com).');
    }
    if (name === "password") {
      if (!value) return t('auth.errors.passwordRequired', 'Password is required.');
    }
    return undefined;
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const err = validateField(name, value);
    setFieldErrors((prev) => ({ ...prev, [name]: err }));
  };

  /* Whether the current error is "email not verified" */
  const isVerifyError =
    errorCode === 'AUTH_008' || // backend ErrorCode.EMAIL_NOT_VERIFIED
    (!!error && error.toLowerCase().includes('verify your email'));

  const handleResendVerification = async () => {
    if (!formData.email || resendState !== 'idle') return;
    setResendState('sending');
    try {
      await authService.resendVerificationEmail(formData.email);
      setResendState('sent');
    } catch {
      setResendState('idle');
      message.error({ content: t('auth.login.resendFailed', 'Could not send the email. Please try again in a minute.'), duration: 4 });
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const errors: FieldErrors = {
      email: validateField("email", formData.email),
      password: validateField("password", formData.password),
    };
    if (Object.values(errors).some(Boolean)) { setFieldErrors(errors); return; }
    try {
      await dispatch(login(formData)).unwrap();
    } catch (err: unknown) {
      const errorMsg = typeof err === "string" ? err : t('auth.login.invalidCredentials', 'Invalid credentials. Please check your email and password.');
      message.error({ content: errorMsg, duration: 5, key: "login-error" });
    }
  };

  /* ── Particles data ── */
  const particles = [
    { top: "8%",  left: "12%", width: 6,  height: 6,  animationDelay: "0s",    animationDuration: "7s"  },
    { top: "20%", left: "82%", width: 4,  height: 4,  animationDelay: "1.2s",  animationDuration: "9s"  },
    { top: "55%", left: "6%",  width: 8,  height: 8,  animationDelay: "2.5s",  animationDuration: "11s" },
    { top: "72%", left: "75%", width: 5,  height: 5,  animationDelay: "0.8s",  animationDuration: "8s"  },
    { top: "38%", left: "90%", width: 3,  height: 3,  animationDelay: "3s",    animationDuration: "6s"  },
    { top: "88%", left: "40%", width: 7,  height: 7,  animationDelay: "1.8s",  animationDuration: "10s" },
    { top: "14%", left: "55%", width: 4,  height: 4,  animationDelay: "4s",    animationDuration: "8s"  },
    { top: "63%", left: "28%", width: 5,  height: 5,  animationDelay: "0.5s",  animationDuration: "12s" },
  ];

  /** Staggered entrance order for the form pieces. */
  const rise = (r: number) => ({ className: "sl-rise", style: { ["--r" as string]: r } as React.CSSProperties });

  return (
    <div className="sl-auth sl-auth--login">
      {/* ── Phone hero: the cake draws itself above the form ── */}
      <div className="sl-auth__hero">
        <div className="sl-auth__hero-top">
          <Link to={route.homeone} className="sl-auth__hero-back">
            <i className="isax isax-arrow-left-2" aria-hidden="true" />{t('nav.home', 'Home')}
          </Link>
          <LanguageSwitcher variant="dark" reload={false} />
        </div>
        <AuthCakeArt className="sl-auth__hero-art" />
        <p className="sl-auth__hero-word">SARALÖWE</p>
        <p className="sl-auth__hero-tag">{t('auth.login.panelTagline', 'The Art of Cake Couture')}</p>
      </div>

      {/* ════════════════════════════════════════════════════════
          LEFT — Cinematic brand panel
      ════════════════════════════════════════════════════════ */}
      <div className="sl-auth__panel sl-auth__panel--left d-none d-lg-flex">
        {/* Background cake image */}
        <div
          className="sl-auth__panel-bg"
          style={{
            backgroundImage: `url(${process.env.PUBLIC_URL}/assets/img/Mockups/012-wide.webp)`,
          }}
        />
        {/* Dark overlay */}
        <div className="sl-auth__panel-overlay" />

        {/* Floating particles */}
        {particles.map((p, i) => (
          <Particle
            key={i}
            style={{
              top: p.top, left: p.left,
              width: p.width, height: p.height,
              animationDelay: p.animationDelay,
              animationDuration: p.animationDuration,
            }}
          />
        ))}

        {/* Panel content */}
        <div className="sl-auth__panel-content">
          <AuthCakeArt className="sl-auth__panel-art" />

          <div className="sl-auth__panel-tagline sl-rise" style={{ ["--r" as string]: 12 } as React.CSSProperties}>{t('auth.login.panelTagline', 'The Art of Cake Couture')}</div>

          <h2 className="sl-auth__panel-headline sl-rise" style={{ ["--r" as string]: 14 } as React.CSSProperties}>
            {t('auth.login.panelHeadline', 'Craft. Create.')}<br />
            <span className="sl-auth__panel-headline--gold">{t('auth.login.panelInspire', 'Inspire.')}</span>
          </h2>

          <p className="sl-auth__panel-desc sl-rise" style={{ ["--r" as string]: 16 } as React.CSSProperties}>
            {t('auth.login.panelDesc', 'Join a world-class atelier where luxury cake design meets artisan mastery. Learn from podium-winning instructors and transform your passion.')}
          </p>

        </div>
      </div>

      {/* ════════════════════════════════════════════════════════
          RIGHT — Form panel
      ════════════════════════════════════════════════════════ */}
      <div className="sl-auth__panel sl-auth__panel--right">
        <div className="sl-auth__form-wrap">

          {/* Logo header */}
          <div className="sl-auth__form-header sl-rise" style={{ ["--r" as string]: 0 } as React.CSSProperties}>
            <Link to={route.homeone} className="sl-auth__logo-link">
              <img
                src={`${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-12.svg`}
                alt="SARALÖWE Academy"
                style={{ height: 42, width: 42, objectFit: "contain" }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
              <span className="sl-auth__logo-text">SARALÖWE</span>
            </Link>
            <div className="sl-auth__form-tools">
              <LanguageSwitcher variant="light" reload={false} />
              <Link to={route.homeone} className="sl-auth__back-link">
                <i className="isax isax-arrow-left-2 me-1" />{t('common.back', 'Back to Home')}
              </Link>
            </div>
          </div>

          {/* Heading */}
          {redirectFrom ? (
            <>
              <h1 {...rise(1)}><span className="sl-auth__form-title d-block mb-0">{t('auth.login.continueTitle', 'Sign in to continue')}</span><span className="sl-auth__title-rule" aria-hidden="true" /></h1>
              <p className="sl-auth__form-subtitle sl-rise" style={{ ["--r" as string]: 2 } as React.CSSProperties}>{continueSubtitle}</p>
            </>
          ) : (
            <>
              <h1 {...rise(1)}><span className="sl-auth__form-title d-block mb-0">{t('auth.login.title', 'Welcome Back')}</span><span className="sl-auth__title-rule" aria-hidden="true" /></h1>
              <p className="sl-auth__form-subtitle sl-rise" style={{ ["--r" as string]: 2 } as React.CSSProperties}>{t('auth.login.subtitle', 'Sign in to continue your journey')}</p>
            </>
          )}

          {/* Registration success alert */}
          {showVerificationAlert && (
            <Alert
              message={t('auth.login.registrationSuccess', 'Registration Successful!')}
              description={
                <div>
                  <p className="mb-2">{t('auth.login.verificationSent', "We've sent a verification email to")} <strong>{registeredEmail}</strong>.</p>
                  <p className="mb-0">{t('auth.login.checkInbox', 'Please check your inbox and click the verification link before logging in.')}</p>
                </div>
              }
              type="success"
              showIcon
              closable
              onClose={() => setShowVerificationAlert(false)}
              className="mb-4"
            />
          )}

          {/* Backend error alert — smart: detects "verify email" and shows resend CTA */}
          {error && !isVerifyError && (
            <Alert
              message={error}
              type="error"
              showIcon
              closable
              onClose={() => dispatch(clearError())}
              className="mb-3"
              style={{ borderRadius: 8 }}
            />
          )}
          {error && isVerifyError && (
            <Alert
              type="warning"
              showIcon
              closable
              onClose={() => { dispatch(clearError()); setResendState('idle'); }}
              className="mb-3"
              style={{ borderRadius: 8 }}
              message={t('auth.login.emailNotVerified', 'Email Not Verified')}
              description={
                resendState === 'sent' ? (
                  <span style={{ color: '#3a7d44' }}>
                    <strong>{t('auth.login.verificationEmailSent', 'Verification email sent!')}</strong> {t('auth.login.checkInboxLink', 'Check your inbox and click the link.')}
                  </span>
                ) : (
                  <span>
                    {t('auth.login.pleaseVerify', 'Please verify your email before signing in.')}{' '}
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendState === 'sending'}
                      style={{
                        background: 'none', border: 'none', padding: 0,
                        color: '#C5912C', fontWeight: 700, cursor: 'pointer',
                        textDecoration: 'underline', fontSize: 'inherit',
                      }}
                    >
                      {resendState === 'sending' ? t('auth.login.sending', 'Sending…') : t('auth.login.resendVerification', 'Resend verification email')}
                    </button>
                  </span>
                )
              }
            />
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Email */}
            <div className="sl-auth__field sl-rise" style={{ ["--r" as string]: 3 } as React.CSSProperties}>
              <label className="sl-auth__label">
                {t('auth.login.email', 'Email')} <span className="sl-auth__required">*</span>
              </label>
              <div className="sl-auth__input-wrap">
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  onBlur={handleBlur}
                  className={`sl-auth__input${fieldErrors.email ? " sl-auth__input--error" : ""}`}
                  placeholder={t('auth.login.emailPlaceholder', 'Enter your email')}
                  disabled={isLoading}
                  autoComplete="email"
                />
                <i className="isax isax-sms sl-auth__input-icon" />
              </div>
              {fieldErrors.email && (
                <div className="sl-auth__field-error">
                  <i className="isax isax-info-circle me-1" />
                  {fieldErrors.email}
                </div>
              )}
            </div>

            {/* Password */}
            <div className="sl-auth__field sl-rise" style={{ ["--r" as string]: 4 } as React.CSSProperties}>
              <label className="sl-auth__label">
                {t('auth.login.password', 'Password')} <span className="sl-auth__required">*</span>
              </label>
              <div className="sl-auth__input-wrap">
                <input
                  type={passwordVisibility.password ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  onBlur={handleBlur}
                  className={`sl-auth__input${fieldErrors.password ? " sl-auth__input--error" : ""}`}
                  placeholder={t('auth.login.passwordPlaceholder', 'Enter your password')}
                  disabled={isLoading}
                  autoComplete="current-password"
                />
                <span
                  className={`sl-auth__toggle-pw isax ${passwordVisibility.password ? "isax-eye" : "isax-eye-slash"}`}
                  onClick={() => togglePasswordVisibility("password")}
                />
              </div>
              {fieldErrors.password && (
                <div className="sl-auth__field-error">
                  <i className="isax isax-info-circle me-1" />
                  {fieldErrors.password}
                </div>
              )}
            </div>

            {/* Remember + Forgot */}
            <div className="sl-auth__row-between sl-rise" style={{ ["--r" as string]: 5 } as React.CSSProperties}>
              <label className="sl-auth__remember">
                <input
                  type="checkbox"
                  className="sl-auth__checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>{t('auth.login.rememberMe', 'Remember Me')}</span>
              </label>
              <Link to={route.forgotpassword} className="sl-auth__forgot">
                {t('auth.login.forgotPassword', 'Forgot Password?')}
              </Link>
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="sl-auth__submit sl-rise"
              style={{ ["--r" as string]: 6 } as React.CSSProperties}
              disabled={isLoading}
            >
              {isLoading ? (
                <><Spin size="small" className="me-2" />{t('auth.login.signingIn', 'Signing In...')}</>
              ) : (
                <>{t('auth.login.signIn', 'Sign In')} <i className="isax isax-arrow-right-3 ms-1" /></>
              )}
            </button>
          </form>

          {/* Sign-up: prominent secondary button when coming from a protected action */}
          {redirectFrom ? (
            <div className="sl-auth__switch sl-rise" style={{ ["--r" as string]: 7 } as React.CSSProperties}>
              <div className="mb-2">{t('auth.login.newHere', 'New to SARALÖWE Academy? It only takes a minute.')}</div>
              <Link
                to={route.register}
                state={{ from: redirectFrom, reason: redirectReason }}
                className="sl-auth__create-btn"
                style={{
                  width: '100%', height: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  border: '2px solid #C5912C', borderRadius: 12, background: 'transparent',
                  color: '#651C32', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
                  fontSize: '0.85rem', textDecoration: 'none',
                }}
              >
                <i className="isax isax-user-add" />{t('auth.login.createAccountFree', 'Create a free account')}
              </Link>
            </div>
          ) : (
            <div className="sl-auth__switch sl-rise" style={{ ["--r" as string]: 7 } as React.CSSProperties}>
              {t('auth.login.noAccount', "Don't have an account?")}{" "}
              <Link to={route.register} className="sl-auth__switch-link">
                {t('auth.login.createOne', 'Create one')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
