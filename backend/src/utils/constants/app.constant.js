export const SUPPORTED_FILE_TYPES = {
  IMAGE: {
    types: ['image/jpeg', 'image/png', 'image/webp'],
    sizeLimit: 2 * 1024 * 1024,
    message: 'Only JPEG/PNG/WEBP images up to 2MB are allowed',
  },
};

export const APPLICATION_STATUS = { FEE_PENDING: 'FEE_PENDING', ELIGIBLE: 'ELIGIBLE' };
export const SHEET_STATUS = { UPLOADED: 'UPLOADED', READY: 'READY', MANUAL_REVIEW: 'MANUAL_REVIEW' };
export const OBJECTION_STATUS = {
  FEE_PENDING: 'FEE_PENDING',
  SUBMITTED: 'SUBMITTED',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
};
