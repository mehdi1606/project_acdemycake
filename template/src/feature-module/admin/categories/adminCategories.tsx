import React, { useEffect, useState } from 'react';
import { hideOnError } from '../../../core/common/imageFallback';
import { useTranslation } from 'react-i18next';

import { Modal, message, Spin, Input, Upload, Button } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import type { UploadProps } from 'antd';

import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import adminService from '../../../services/api/admin.service';
import { getFileUrl, getImageUrl } from '../../../environment';
import { CourseCategory } from '../../../services/api/types';

const { TextArea } = Input;

const AdminCategories = () => {
  const { t } = useTranslation();
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CourseCategory | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<CourseCategory | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    displayOrder: 0,
    nameEn: '',
    nameAr: '',
    descriptionEn: '',
    descriptionAr: '',
  });

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      setIsLoading(true);
      const data = await adminService.getCategories();
      if (Array.isArray(data)) {
        setCategories(data);
      } else {
        setCategories([]);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
      message.error(t('admin.categories.loadError', "We couldn't load the categories. Refresh the page to try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const openCreateModal = () => {
    setIsEditMode(false);
    setEditingCategory(null);
    setFormData({ name: '', description: '', displayOrder: categories.length, nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '' });
    setImageFile(null);
    setIsModalOpen(true);
  };

  const openEditModal = (category: CourseCategory) => {
    setIsEditMode(true);
    setEditingCategory(category);
    setFormData({
      // Base fields must come from the raw values: name/description are localized for display
      // and saving them back would overwrite the base text with a translation.
      name: category.baseName ?? category.name,
      description: (category.baseDescription ?? category.description) || '',
      displayOrder: category.displayOrder || 0,
      nameEn: category.nameEn || '',
      nameAr: category.nameAr || '',
      descriptionEn: category.descriptionEn || '',
      descriptionAr: category.descriptionAr || '',
    });
    setImageFile(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    const submitData = {
      ...formData,
      name: formData.name.trim() || formData.nameEn?.trim() || formData.nameAr?.trim() || '',
    };

    if (!submitData.name) {
      message.error(t('admin.categories.nameRequired', 'Please enter a category name (English or Arabic).'));
      return;
    }

    setIsSubmitting(true);

    try {
      let category: CourseCategory;

      if (isEditMode && editingCategory) {
        category = await adminService.updateCategory(editingCategory.id, submitData);
        message.success(t('admin.categories.updated', 'Category updated successfully'));
      } else {
        category = await adminService.createCategory(submitData);
        message.success(t('admin.categories.created', 'Category created successfully'));
      }

      if (imageFile && category && category.id) {
        try {
          await adminService.uploadCategoryImage(category.id, imageFile);
          message.success(t('admin.categories.imageUploaded', 'Image uploaded successfully'));
        } catch (imgError) {
          console.error('Image upload error:', imgError);
          message.warning(t('admin.categories.imageUploadFailed', 'Category saved, but the image upload failed. Edit the category to try the image again.'));
        }
      }

      setIsModalOpen(false);
      setImageFile(null);
      setFormData({ name: '', description: '', displayOrder: 0, nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '' });
      await fetchCategories();
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message ||
                          error?.message ||
                          (isEditMode
                            ? t('admin.categories.updateError', "The category couldn't be updated. Please try again.")
                            : t('admin.categories.createError', "The category couldn't be created. Please try again."));
      message.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImageChange: UploadProps['onChange'] = (info) => {
    // With beforeUpload returning false, Ant passes the raw File as info.file
    // (originFileObj is undefined here), so fall back to info.file itself.
    if (info.file.status === 'removed') { setImageFile(null); return; }
    const raw = (info.file.originFileObj ?? info.file) as unknown as File;
    if (raw) setImageFile(raw);
  };

  const openDeleteModal = (category: CourseCategory) => {
    setCategoryToDelete(category);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!categoryToDelete) return;

    try {
      setIsSubmitting(true);
      await adminService.deleteCategory(categoryToDelete.id);
      message.success(t('admin.categories.deleted', 'Category deleted successfully'));
      setDeleteModalOpen(false);
      setCategoryToDelete(null);
      fetchCategories();
    } catch (error) {
      message.error(t('admin.categories.deleteError', "This category couldn't be deleted. It probably still has courses: move them to another category first."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LuxuryDashboardLayout>
      {/* Page Header */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <h5 style={{ fontWeight: 700, color: 'var(--lx-text)', marginBottom: 4 }}>{t('admin.categories.title', 'Category Management')}</h5>
          <p style={{ color: 'var(--lx-text-muted)', margin: 0, fontSize: 13 }}>{t('admin.categories.manageCategoriesDesc', 'Create and manage course categories')}</p>
        </div>
        <button className="lx-btn lx-btn-gold" onClick={openCreateModal}>
          <i className="isax isax-add" />
          {t('admin.categories.addCategory', 'Add Category')}
        </button>
      </div>

      {/* Stats Cards */}
      <div className="row g-4 mb-4">
        <div className="col-md-4">
          <div className="lx-stat-card">
            <div className="stat-icon gold">
              <i className="isax isax-folder-2" />
            </div>
            <div className="stat-info">
              <p className="stat-label">{t('admin.categories.totalCategories', 'Total Categories')}</p>
              <h3 className="stat-value">{categories.length}</h3>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="lx-stat-card">
            <div className="stat-icon sage">
              <i className="isax isax-book" />
            </div>
            <div className="stat-info">
              <p className="stat-label">{t('admin.categories.courseCount', 'Total Courses')}</p>
              <h3 className="stat-value">
                {categories.reduce((sum, cat) => sum + (cat.coursesCount || 0), 0)}
              </h3>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="lx-stat-card">
            <div className="stat-icon rose">
              <i className="isax isax-image" />
            </div>
            <div className="stat-info">
              <p className="stat-label">{t('admin.categories.withImages', 'With Images')}</p>
              <h3 className="stat-value">
                {categories.filter(cat => cat.imageUrl).length}
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Categories Grid */}
      {isLoading ? (
        <div className="d-flex justify-content-center align-items-center py-5">
          <Spin size="large" />
        </div>
      ) : categories.length === 0 ? (
        <div className="lx-card">
          <div className="lx-card-body">
            <div className="lx-empty-state">
              <div className="empty-icon"><i className="isax isax-folder-2" /></div>
              <h6>{t('admin.categories.noCategories', 'No Categories Yet')}</h6>
              <p>{t('admin.categories.createFirstCategory', 'Create your first category to organize your courses.')}</p>
              <button className="lx-btn lx-btn-gold" onClick={openCreateModal}>
                <i className="isax isax-add" />
                {t('admin.categories.addCategory', 'Create Category')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="row g-4">
          {categories.map((category) => (
            <div key={category.id} className="col-md-6 col-lg-4">
              <div className="lx-card h-100" style={{ overflow: 'hidden' }}>
                <div
                  className="d-flex align-items-center justify-content-center"
                  style={{
                    height: 150,
                    overflow: 'hidden',
                    background: 'rgba(101, 28, 50, 0.03)',
                  }}
                >
                  {category.imageUrl ? (
                    <img
                      src={getImageUrl(category.imageUrl, 640) ?? category.imageUrl}
                      onError={hideOnError}
                      alt={category.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <i className="isax isax-folder-2" style={{ fontSize: 48, color: 'var(--lx-gold)' }} />
                  )}
                </div>
                <div className="lx-card-body">
                  <h5 style={{ fontSize: 15, fontWeight: 700, color: 'var(--lx-text)', marginBottom: 6 }}>
                    {category.name}
                  </h5>
                  <p style={{ fontSize: 13, color: 'var(--lx-text-muted)', minHeight: 40, marginBottom: 12, lineHeight: 1.6 }}>
                    {category.description || t('admin.categories.noDescription', 'No description')}
                  </p>
                  <div className="d-flex align-items-center justify-content-between">
                    <span className="lx-badge badge-info">
                      <i className="isax isax-book me-1" />
                      {category.coursesCount || 0} Courses
                    </span>
                    <div className="d-flex gap-2">
                      <button
                        className="lx-btn lx-btn-outline lx-btn-sm"
                        onClick={() => openEditModal(category)}
                        title={t('common.edit', 'Edit')}
                      >
                        <i className="isax isax-edit-2" />
                      </button>
                      <button
                        className="lx-btn lx-btn-sm"
                        style={{ background: 'rgba(101, 28, 50, 0.08)', color: '#651C32', border: '1.5px solid rgba(101, 28, 50, 0.15)' }}
                        onClick={() => openDeleteModal(category)}
                        title={t('common.delete', 'Delete')}
                      >
                        <i className="isax isax-trash" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        title={isEditMode ? t('admin.categories.editCategory', 'Edit Category') : t('admin.categories.addCategory', 'Create New Category')}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        width={700}
        footer={[
          <Button key="cancel" onClick={() => setIsModalOpen(false)}>
            {t('common.cancel', 'Cancel')}
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={isSubmitting}
            onClick={handleSubmit}
          >
            {isEditMode ? t('common.update', 'Update') : t('common.create', 'Create')}
          </Button>,
        ]}
      >
        {/* Category Name — EN / AR side by side */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text)', marginBottom: 6 }}>
            {t('admin.categories.categoryName', 'Category Name')} <span style={{ color: '#651C32' }}>*</span>
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, color: '#7C6A73', marginBottom: 4 }}>🇬🇧 English</label>
              <Input
                value={formData.nameEn}
                onChange={(e) => setFormData({ ...formData, nameEn: e.target.value, name: formData.nameAr || e.target.value })}
                placeholder={t('admin.categories.namePlaceholderEn', 'Category name in English')}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, color: '#7C6A73', marginBottom: 4, textAlign: 'right' }}>العربية 🇲🇦</label>
              <Input
                dir="rtl"
                value={formData.nameAr}
                onChange={(e) => setFormData({ ...formData, nameAr: e.target.value, name: e.target.value || formData.nameEn })}
                placeholder="اسم الفئة بالعربية"
              />
            </div>
          </div>
        </div>

        {/* Description — EN / AR side by side */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text)', marginBottom: 6 }}>
            {t('admin.categories.description', 'Description')}
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, color: '#7C6A73', marginBottom: 4 }}>🇬🇧 English</label>
              <TextArea
                value={formData.descriptionEn}
                onChange={(e) => setFormData({ ...formData, descriptionEn: e.target.value, description: formData.descriptionAr || e.target.value })}
                placeholder={t('admin.categories.descPlaceholderEn', 'Description in English')}
                rows={3}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, color: '#7C6A73', marginBottom: 4, textAlign: 'right' }}>العربية 🇲🇦</label>
              <TextArea
                dir="rtl"
                value={formData.descriptionAr}
                onChange={(e) => setFormData({ ...formData, descriptionAr: e.target.value, description: e.target.value || formData.descriptionEn })}
                placeholder="الوصف بالعربية"
                rows={3}
              />
            </div>
          </div>
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text)', marginBottom: 6 }}>
            {t('admin.categories.displayOrder', 'Display Order')}
          </label>
          <Input
            type="number"
            value={formData.displayOrder}
            onChange={(e) => setFormData({ ...formData, displayOrder: parseInt(e.target.value) || 0 })}
            placeholder={t('admin.categories.displayOrderPlaceholder', 'Enter display order')}
          />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text)', marginBottom: 6 }}>
            {t('admin.categories.categoryImage', 'Category Image')}
          </label>
          <Upload
            beforeUpload={() => false}
            onChange={handleImageChange}
            maxCount={1}
            accept="image/*"
            listType="picture"
          >
            <Button icon={<UploadOutlined />}>{t('admin.categories.selectImage', 'Select Image')}</Button>
          </Upload>
          {isEditMode && editingCategory?.imageUrl && !imageFile && (
            <div style={{ marginTop: 8 }}>
              <p style={{ color: 'var(--lx-text-muted)', fontSize: 12, marginBottom: 4 }}>{t('admin.categories.currentImage', 'Current image:')}</p>
              <img
                src={getFileUrl(editingCategory.imageUrl) ?? editingCategory.imageUrl}
                onError={hideOnError}
                alt={t('admin.categories.currentImageAlt', 'Current image')}
                style={{ maxWidth: '100%', maxHeight: 150, objectFit: 'cover', borderRadius: 'var(--lx-radius)' }}
              />
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        title={t('admin.categories.deleteCategory', 'Delete Category')}
        open={deleteModalOpen}
        onCancel={() => {
          setDeleteModalOpen(false);
          setCategoryToDelete(null);
        }}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setDeleteModalOpen(false);
              setCategoryToDelete(null);
            }}
          >
            {t('common.cancel', 'Cancel')}
          </Button>,
          <Button
            key="delete"
            type="primary"
            danger
            loading={isSubmitting}
            onClick={handleDelete}
          >
            {t('common.delete', 'Delete')}
          </Button>,
        ]}
      >
        <p style={{ color: 'var(--lx-text)' }}>
          Are you sure you want to delete the category{' '}
          <strong>{categoryToDelete?.name}</strong>?
        </p>
        {categoryToDelete && (categoryToDelete.coursesCount || 0) > 0 && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--lx-radius-sm)',
              background: 'rgba(101, 28, 50, 0.06)',
              border: '1px solid rgba(101, 28, 50, 0.12)',
              color: '#651C32',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <i className="isax isax-warning-2" />
            This category has {categoryToDelete.coursesCount} courses. You cannot delete it
            until all courses are moved to a different category.
          </div>
        )}
      </Modal>
    </LuxuryDashboardLayout>
  );
};

export default AdminCategories;
