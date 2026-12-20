import React from 'react';

export function Notice({ notice, className = '' }) {
  if (!notice?.text) return null;
  const tone =
    notice.type === 'error'
      ? 'alert-error'
      : notice.type === 'success'
        ? 'alert-success'
        : 'alert-info';

  return <div className={`alert ${tone} ${className}`}>{notice.text}</div>;
}

