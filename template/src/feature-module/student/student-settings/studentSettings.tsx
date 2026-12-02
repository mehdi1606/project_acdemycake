import React, { useState, useEffect, useRef } from "react"
import { useTranslation } from "react-i18next"
import LuxuryDashboardLayout from "../../../components/LuxuryDashboardLayout"
import ExperienceSettingsCard from '../../../experience/ExperienceSettingsCard';
import { all_routes } from "../../router/all_routes"
import { Link } from "react-router-dom"
import SettingsLinks from "./settingsLinks/settingsLinks"
import SettingsModal from "./settingsModal/settingsModal"
import { useAppSelector, useAppDispatch } from "../../../core/redux/hooks"
import { setUser } from "../../../core/redux/authSlice"
import profileService from "../../../services/api/profile.service"
import { extractApiError, extractApiErrorCode } from "../../../services/api/error.utils"
import { AvatarPrepareError, avatarErrorKeyFromCode, prepareAvatar } from "../../../components/avatar/avatarImage"
import { getFileUrl, getImageUrl } from "../../../environment"
import { App } from "antd"
import AvatarImage from "../../../components/AvatarImage";

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 14px',
  border: '1.5px solid rgba(101, 28, 50, 0.12)',
  borderRadius: 'var(--lx-radius-sm)',
  fontSize: 14,
  outline: 'none',
  background: 'rgba(255,255,255,0.6)',
  color: 'var(--lx-text)',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--lx-text-mid)',
  marginBottom: 6,
}

/** `links` replaces the student tab bar (the instructor Settings page reuses this form). */
const StudentSettings = ({ links }: { links?: React.ReactNode } = {}) => {
  const { t } = useTranslation()
  const route = all_routes
  const dispatch = useAppDispatch()
  const { user } = useAppSelector((state) => state.auth)
  const { message } = App.useApp()

  const [saving, setSaving] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    bio: "",
  })

  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName || "",
        phone: user.phone || "",
        bio: user.bio || "",
      })
    }
  }, [user])

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (name === "fullName" && nameError) setNameError(null)
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    e.target.value = ""

    try {
      setAvatarUploading(true)
      // 1 MB max on the server: big photos are resized/compressed here first.
      let ready: File
      try {
        ready = await prepareAvatar(file)
      } catch (err) {
        const key = err instanceof AvatarPrepareError ? err.key : 'unreadable'
        message.error(t(`avatarRequired.errors.${key}`))
        return
      }
      const avatarUrl = await profileService.uploadAvatar(ready)
      if (user) {
        dispatch(setUser({ ...user, avatarUrl }))
      }
      message.success(t('student.settings.photoUpdated', 'Profile photo updated successfully'))
    } catch (error) {
      const key = avatarErrorKeyFromCode(extractApiErrorCode(error))
      message.error(key
        ? t(`avatarRequired.errors.${key}`)
        : extractApiError(error, t('student.settings.photoUploadError', 'Failed to upload profile photo. Please try again.')))
    } finally {
      setAvatarUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.fullName.trim()) {
      setNameError(t('auth.errors.fullNameRequired', 'Please enter your full name.'))
      return
    }

    if (formData.fullName.trim().length < 2 || formData.fullName.length > 100) {
      setNameError(t('student.settings.errNameLength', 'Your name must be between 2 and 100 characters.'))
      return
    }

    try {
      setSaving(true)
      const updatedUser = await profileService.updateProfile({
        fullName: formData.fullName,
        phone: formData.phone || undefined,
        bio: formData.bio || undefined,
      })
      dispatch(setUser(updatedUser))
      message.success(t('student.settings.profileUpdated', 'Profile updated successfully'))
    } catch (error) {
      message.error(extractApiError(error, t('student.settings.profileUpdateError', 'Failed to update profile. Please try again.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <LuxuryDashboardLayout>
      <div style={{ marginBottom: 20 }}>
        <h5 style={{ fontSize: 20, fontWeight: 700, color: 'var(--lx-text)', margin: 0 }}>{t('student.settings.title', 'Settings')}</h5>
      </div>

      {links ?? <SettingsLinks />}

      {/* Profile Form Card */}
      <div className="lx-card" style={{ marginBottom: 24 }}>
        <div className="lx-card-body">
          <form onSubmit={handleSubmit} noValidate>
            {/* Avatar Upload */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 20, marginBottom: 32,
              padding: 20, borderRadius: 'var(--lx-radius)',
              background: 'rgba(101, 28, 50, 0.02)', border: '1px solid rgba(101, 28, 50, 0.04)',
            }}>
              <Link
                to={route.studentProfile}
                style={{
                  width: 88, height: 88, borderRadius: '50%', flexShrink: 0,
                  border: '3px solid rgba(101, 28, 50, 0.1)', overflow: 'hidden',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'rgba(255,255,255,0.6)',
                }}
              >
                {avatarUploading ? (
                  <div style={{ width: 24, height: 24, borderRadius: '50%', border: '3px solid var(--lx-primary)', borderTopColor: 'transparent', animation: 'spin 1s linear infinite' }} />
                ) : (
                  <AvatarImage
                    src={user?.avatarUrl ? (getImageUrl(user.avatarUrl, 256) ?? user.avatarUrl) : null}
                    name={user?.fullName}
                  />
                )}
              </Link>
              <div>
                <h6 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 600, color: 'var(--lx-text)' }}>
                  <Link to={route.studentProfile} style={{ color: 'inherit', textDecoration: 'none' }}>{t('student.profile.uploadPhoto', 'Profile Photo')}</Link>
                </h6>
                <p style={{ fontSize: 13, color: 'var(--lx-text-muted)', margin: '0 0 10px' }}>
                  {t('avatarRequired.picker.hint')}
                </p>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    disabled={avatarUploading}
                    style={{ display: 'none' }}
                  />
                  <button
                    type="button"
                    className="lx-btn lx-btn-outline lx-btn-sm"
                    disabled={avatarUploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {avatarUploading ? t('student.settings.uploading', 'Uploading...') : t('student.profile.uploadPhoto', 'Upload Photo')}
                  </button>
                </div>
              </div>
            </div>

            {/* Personal Details */}
            <div style={{ marginBottom: 24 }}>
              <h5 style={{ fontSize: 16, fontWeight: 700, color: 'var(--lx-text)', marginBottom: 4 }}>{t('student.settings.personalDetails', 'Personal Details')}</h5>
              <p style={{ fontSize: 13, color: 'var(--lx-text-muted)', margin: 0 }}>{t('student.settings.personalDetailsDesc', 'Edit your personal information')}</p>
              <p style={{ fontSize: 12, color: 'var(--lx-text-muted)', margin: '6px 0 0' }}>
                <span style={{ color: '#651C32' }}>*</span> {t('common.requiredFields', 'Required fields')}
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
              <div>
                <label style={labelStyle}>
                  {t('student.profile.fullName', 'Full Name')} <span style={{ color: '#651C32' }}>*</span>
                </label>
                <input
                  type="text"
                  name="fullName"
                  style={nameError ? { ...inputStyle, borderColor: '#651C32' } : inputStyle}
                  aria-invalid={!!nameError}
                  value={formData.fullName}
                  onChange={handleInputChange}
                  placeholder={t('student.settings.enterFullName', 'Enter your full name')}
                  minLength={2}
                  maxLength={100}
                  required
                />
                {nameError && (
                  <small style={{ fontSize: 12, color: '#651C32', display: 'flex', alignItems: 'center', gap: 4, marginTop: 5 }}>
                    <i className="isax isax-info-circle" />{nameError}
                  </small>
                )}
              </div>

              <div>
                <label style={labelStyle}>{t('student.profile.email', 'Email')}</label>
                <input
                  type="email"
                  style={{ ...inputStyle, background: 'rgba(101, 28, 50, 0.03)', cursor: 'not-allowed' }}
                  value={user?.email || ""}
                  disabled
                />
                <small style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{t('student.settings.emailCannotChange', 'Email cannot be changed')}</small>
              </div>

              <div>
                <label style={labelStyle}>{t('student.profile.phone', 'Phone Number')}</label>
                <input
                  type="tel"
                  name="phone"
                  style={inputStyle}
                  value={formData.phone}
                  onChange={handleInputChange}
                  placeholder={t('auth.register.phoneExample', '+212 6 12 34 56 78')}
                  dir="ltr"
                />
                <small style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>
                  {t('auth.register.phoneHint', 'With country code, used for WhatsApp about your bookings (optional)')}
                </small>
              </div>

              <div>
                <label style={labelStyle}>{t('student.settings.memberSince', 'Member Since')}</label>
                <input
                  type="text"
                  style={{ ...inputStyle, background: 'rgba(101, 28, 50, 0.03)', cursor: 'not-allowed' }}
                  value={user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : ""}
                  disabled
                />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>{t('student.profile.bio', 'Bio')}</label>
                <textarea
                  rows={4}
                  name="bio"
                  style={{ ...inputStyle, resize: 'vertical' as const }}
                  value={formData.bio}
                  onChange={handleInputChange}
                  placeholder={t('student.settings.bioPlaceholder', 'Tell us about yourself...')}
                  maxLength={1000}
                />
                <small style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{t('student.settings.charCount', '{{n}}/1000 characters', { n: formData.bio.length })}</small>
              </div>
            </div>

            <div style={{ marginTop: 24 }}>
              <button type="submit" className="lx-btn lx-btn-gold" disabled={saving}>
                {saving ? (
                  <>
                    <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #fff', borderTopColor: 'transparent', animation: 'spin 1s linear infinite', display: 'inline-block', marginRight: 8 }} />
                    {t('student.settings.saving', 'Saving...')}
                  </>
                ) : t('student.profile.saveChanges', 'Update Profile')}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Delete Account */}
      <ExperienceSettingsCard />

      <div className="lx-card" style={{ marginBottom: 0 }}>
        <div className="lx-card-body">
          <h5 style={{ fontSize: 16, fontWeight: 700, color: 'var(--lx-text)', marginBottom: 12 }}>{t('student.settings.deleteAccount', 'Delete Account')}</h5>
          <h6 style={{ fontSize: 14, fontWeight: 600, color: 'var(--lx-text)', marginBottom: 4 }}>
            {t('student.settings.deleteAccountConfirm', 'Are you sure you want to delete your account?')}
          </h6>
          <p style={{ fontSize: 13, color: 'var(--lx-text-muted)', marginBottom: 16 }}>
            {t('student.settings.deleteAccountDesc', 'Permanently removes your account and associated data from the system.')}
          </p>
          <button
            type="button"
            className="lx-btn"
            style={{
              background: 'rgba(101, 28, 50, 0.08)',
              color: '#651C32',
              border: '1.5px solid rgba(101, 28, 50, 0.15)',
            }}
            data-bs-toggle="modal"
            data-bs-target="#delete_account"
          >
            {t('student.settings.deleteAccount', 'Delete Account')}
          </button>
        </div>
      </div>

      <SettingsModal />
    </LuxuryDashboardLayout>
  )
}

export default StudentSettings
