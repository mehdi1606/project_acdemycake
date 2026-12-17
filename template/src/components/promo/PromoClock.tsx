import React from 'react';
import { useTranslation } from 'react-i18next';
import { Countdown } from './usePromo';

/** "14 days 07:41:03": the days in the page's language, the time always left to right. */
const PromoClock: React.FC<{ left: Countdown }> = ({ left }) => {
  const { t } = useTranslation();
  return (
    <span className="sl-promo-clock">
      {left.d > 0 && <><bdi>{left.d} {t('promo.days', 'days')}</bdi>{' '}</>}
      <bdi dir="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>{left.h}:{left.m}:{left.s}</bdi>
    </span>
  );
};

export default PromoClock;
