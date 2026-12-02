import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ImageWithBasePath from '../../../../core/common/imageWithBasePath';
import Slider from 'react-slick';
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';
import { all_routes } from '../../../router/all_routes';
import { courseService } from '../../../../services/api/course.service';
import { CourseCategory } from '../../../../services/api/types';
import { getFileUrl, getImageUrl } from '../../../../environment';
import { Spin } from 'antd';
import { getLocalizedCategory } from '../../../../hooks/useLocalizedCategory';

const Topcourses = () => {
  const { t, i18n } = useTranslation()
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoading(true);
        const response = await courseService.getCategories();
        // Handle different response formats
        if (Array.isArray(response)) {
          setCategories(response);
        } else if (response && typeof response === 'object') {
          const data = (response as any).content || (response as any).data || [];
          setCategories(Array.isArray(data) ? data : []);
        } else {
          setCategories([]);
        }
      } catch (err) {
        console.error('Error fetching categories:', err);
        setCategories([]);
      } finally {
        setLoading(false);
      }
    };

    fetchCategories();
  }, []);

  const topcourseslider = {
    infinite: true,
    slidesToShow: 6,
    slidesToScroll: 1,
    responsive: [
      {
        breakpoint: 1200,
        settings: {
          slidesToShow: 4,
          infinite: true,
          dots: false,
        },
      },
      {
        breakpoint: 992,
        settings: {
          slidesToShow: 3,
          infinite: true,
          dots: false,
        },
      },
      {
        breakpoint: 768,
        settings: {
          slidesToShow: 2,
        },
      },
      {
        breakpoint: 480,
        settings: {
          slidesToShow: 1,
        },
      },
    ],
  };

  const route = all_routes;

  const getCategoryIcon = (category: CourseCategory) => {
    const resolvedUrl = getImageUrl(category.imageUrl, 640);
    if (resolvedUrl) return resolvedUrl;
    // Default category icons
    const defaultIcons = [
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-6.svg`,
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-7.svg`,
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-8.svg`,
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-9.svg`,
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-10.svg`,
      `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-11.svg`,
    ];
    // Use hash of category id string for consistent icon selection
    const hash = category.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return defaultIcons[hash % defaultIcons.length];
  };

  if (loading) {
    return (
      <section className="top-courses-sec">
        <ImageWithBasePath className="top-courses-bg" src="./assets/img/bg/bg-20.webp" alt="img" />
        <div className="container text-center py-5">
          <Spin size="large" />
          <p className="mt-3">{t('topCourses.loadingCategories', 'Loading categories...')}</p>
        </div>
      </section>
    );
  }

  if (categories.length === 0) {
    return (
      <section className="top-courses-sec">
        <ImageWithBasePath className="top-courses-bg" src="./assets/img/bg/bg-20.webp" alt="img" />
        <div className="container">
          <div className="section-header text-center">
            <span className="fw-medium text-secondary text-decoration-underline mb-2 d-inline-block">
              {t('topCourses.ourCategories', 'Our Categories')}
            </span>
            <h2>{t('topCourses.title', 'Top Courses & Categories')}</h2>
            <p>{t('topCourses.comingSoon', 'Categories will be available soon!')}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="top-courses-sec">
        <ImageWithBasePath className="top-courses-bg" src="./assets/img/bg/bg-20.webp" alt="img" />
        <div className="container">
          <div className="section-header text-center">
            <span className="fw-medium text-secondary text-decoration-underline mb-2 d-inline-block">
              {t('topCourses.ourCategories', 'Our Categories')}
            </span>
            <h2>{t('topCourses.title', 'Top Courses & Categories')}</h2>
            <p>
              {t('topCourses.description', 'The right course, guided by an expert mentor, can provide invaluable insights, practical skills')}
            </p>
          </div>
          <Slider {...topcourseslider} className="top-courses-slider lazy">
            {categories.map((category) => (
              <div key={category.id}>
                <div className="categories-item categories-item-three mb-0">
                  <img
                    className="mx-auto"
                    src={getCategoryIcon(category)}
                    alt={getLocalizedCategory(category, i18n.language).name}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `${process.env.PUBLIC_URL}/assets/img/category/icons/icon-6.svg`;
                    }}
                    style={{ width: '60px', height: '60px' }}
                  />
                  <h6 className="title">
                    <Link to={route.masterclass}>{getLocalizedCategory(category, i18n.language).name}</Link>
                  </h6>
                  {category.coursesCount > 0 && (
                    <span className="badge badge-soft-primary mt-2">{category.coursesCount} {t('topCourses.courses', 'courses')}</span>
                  )}
                </div>
              </div>
            ))}
          </Slider>
          <Link to={route.masterclass} className="btn btn-primary btn-md">
            {t('topCourses.viewAllMasterclasses', 'View All Masterclasses')}
          </Link>
        </div>
      </section>
    </>
  );
};

export default Topcourses;
