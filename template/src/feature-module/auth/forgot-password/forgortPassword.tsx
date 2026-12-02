import React, { useState } from "react";
import { Link } from "react-router-dom";
import { all_routes } from "../../router/all_routes";
import authService from "../../../services/api/auth.service";
import { extractApiError } from "../../../services/api/error.utils";
import { Alert, Spin } from "antd";
import { useTranslation } from "react-i18next";

const Particle: React.FC<{ style: React.CSSProperties }> = ({ style }) => (
  <div className="sl-auth__particle" style={style} />
);

const particles = [
  { top: "8%",  left: "12%", width: 6,  height: 6,  animationDelay: "0s",   animationDuration: "7s"  },
  { top: "20%", left: "82%", width: 4,  height: 4,  animationDelay: "1.2s", animationDuration: "9s"  },
  { top: "55%", left: "6%",  width: 8,  height: 8,  animationDelay: "2.5s", animationDuration: "11s" },
  { top: "72%", left: "75%", width: 5,  height: 5,  animationDelay: "0.8s", animationDuration: "8s"  },
  { top: "38%", left: "90%", width: 3,  height: 3,  animationDelay: "3s",   animationDuration: "6s"  },
  { top: "88%", left: "40%", width: 7,  height: 7,  animationDelay: "1.8s", animationDuration: "10s" },
  { top: "14%", left: "55%", width: 4,  height: 4,  animationDelay: "4s",   animationDuration: "8s"  },
  { top: "63%", left: "28%", width: 5,  height: 5,  animationDelay: "0.5s", animationDuration: "12s" },
];

const ForgotPassword: React.FC = () => {
  const { t } = useTranslation();
  const route = all_routes;

  const [email, setEmail]         = useState("");
  const [emailError, setEmailError] = useState("");
  const [apiError, setApiError]   = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess]     = useState(false);

  const validateEmail = (value: string): string => {
    if (!value.trim()) return t("auth.forgotPassword.emailRequired", "Email is required.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return t("auth.forgotPassword.emailInvalid", "Please enter a valid email address.");
    return "";
  };

  const handleBlur = () => setEmailError(validateEmail(email));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    if (emailError) setEmailError("");
    if (apiError)   setApiError("");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const err = validateEmail(email);
    if (err) { setEmailError(err); return; }

    setIsLoading(true);
    setApiError("");
    try {
      await authService.forgotPassword(email);
      setSuccess(true);
    } catch (error: unknown) {
      setApiError(extractApiError(error, t("auth.forgotPassword.failedError", "Failed to send reset email. Please try again.")));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="sl-auth">
      {/* ── LEFT — brand panel ───────────────────────────────── */}
      <div className="sl-auth__panel sl-auth__panel--left d-none d-lg-flex">
        <div
          className="sl-auth__panel-bg"
          style={{ backgroundImage: `url(${process.env.PUBLIC_URL}/assets/img/Mockups/012-wide.webp)` }}
        />
        <div className="sl-auth__panel-overlay" />
        {particles.map((p, i) => (
          <Particle key={i} style={{ top: p.top, left: p.left, width: p.width, height: p.height, animationDelay: p.animationDelay, animationDuration: p.animationDuration }} />
        ))}
        <div className="sl-auth__panel-content">
          <div className="sl-auth__panel-logo">
            <img
              src={`${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-12.svg`}
              alt="SARALÖWE Academy"
              style={{ height: 56, width: 56, objectFit: "contain" }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          </div>
          <div className="sl-auth__panel-tagline">{t("auth.login.panelTagline", "The Art of Cake Couture")}</div>
          <h2 className="sl-auth__panel-headline">
            {t("auth.login.panelHeadline", "Craft. Create.")}<br />
            <span className="sl-auth__panel-headline--gold">{t("auth.login.panelInspire", "Inspire.")}</span>
          </h2>
          <p className="sl-auth__panel-desc">
            {t("auth.login.panelDesc", "Join a world-class atelier where luxury cake design meets artisan mastery. Learn from podium-winning instructors and transform your passion.")}
          </p>
        </div>
      </div>

      {/* ── RIGHT — form panel ───────────────────────────────── */}
      <div className="sl-auth__panel sl-auth__panel--right">
        <div className="sl-auth__form-wrap">

          {/* Logo header */}
          <div className="sl-auth__form-header">
            <Link to={route.homeone} className="sl-auth__logo-link">
              <img
                src={`${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-12.svg`}
                alt="SARALÖWE Academy"
                style={{ height: 42, width: 42, objectFit: "contain" }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
              <span className="sl-auth__logo-text">SARALÖWE</span>
            </Link>
            <Link to={route.login} className="sl-auth__back-link">
              <i className="isax isax-arrow-left-2 me-1" />
              {t("auth.login.signIn", "Sign In")}
            </Link>
          </div>

          {success ? (
            /* ── Success state ── */
            <>
              <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
                <div style={{
                  width: 64, height: 64, borderRadius: "50%",
                  background: "rgba(197, 145, 44, 0.1)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  margin: "0 auto 1rem",
                }}>
                  <i className="isax isax-sms" style={{ fontSize: 32, color: "var(--sl-gold, #C5912C)" }} />
                </div>
                <h1 className="sl-auth__form-title" style={{ textAlign: "center" }}>
                  {t("auth.forgotPassword.checkEmail", "Check Your Email")}
                </h1>
                <p className="sl-auth__form-subtitle" style={{ textAlign: "center" }}>
                  {t("auth.forgotPassword.linkSent", "We've sent a password reset link to")}{" "}
                  <strong style={{ color: "var(--sl-burgundy, #651C32)" }}>{email}</strong>.{" "}
                  {t("auth.forgotPassword.checkSpam", "Check your inbox and spam folder.")}
                </p>
              </div>
              <div className="sl-auth__switch">
                {t("auth.forgotPassword.didntReceive", "Didn't receive it?")}{" "}
                <button
                  type="button"
                  className="sl-auth__switch-link"
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
                  onClick={() => { setSuccess(false); setEmail(""); }}
                >
                  {t("common.tryAgain", "Try again")}
                </button>
              </div>
            </>
          ) : (
            /* ── Form state ── */
            <>
              <h1 className="sl-auth__form-title">
                {t("auth.forgotPassword.title", "Forgot Password?")}
              </h1>
              <p className="sl-auth__form-subtitle">
                {t("auth.forgotPassword.subtitle", "Enter your email and we'll send you a link to reset your password.")}
              </p>

              {apiError && (
                <Alert
                  message={apiError}
                  type="error"
                  showIcon
                  closable
                  onClose={() => setApiError("")}
                  style={{ borderRadius: 8, marginBottom: "1rem" }}
                />
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="sl-auth__field">
                  <label className="sl-auth__label">
                    {t("auth.forgotPassword.email", "Email")}
                    <span className="sl-auth__required"> *</span>
                  </label>
                  <div className="sl-auth__input-wrap">
                    <input
                      type="email"
                      name="email"
                      value={email}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      className={`sl-auth__input${emailError ? " sl-auth__input--error" : ""}`}
                      placeholder={t("auth.forgotPassword.emailPlaceholder", "Enter your email address")}
                      disabled={isLoading}
                      autoComplete="email"
                    />
                    <i className="isax isax-sms sl-auth__input-icon" />
                  </div>
                  {emailError && (
                    <div className="sl-auth__field-error">
                      <i className="isax isax-info-circle me-1" />
                      {emailError}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="sl-auth__submit"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <><Spin size="small" className="me-2" />{t("auth.forgotPassword.sending", "Sending...")}</>
                  ) : (
                    <>{t("auth.forgotPassword.sendLink", "Send Reset Link")} <i className="isax isax-arrow-right-3 ms-1" /></>
                  )}
                </button>
              </form>

              <div className="sl-auth__switch">
                {t("auth.forgotPassword.rememberPassword", "Remember your password?")}{" "}
                <Link to={route.login} className="sl-auth__switch-link">
                  {t("auth.login.signIn", "Sign In")}
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
