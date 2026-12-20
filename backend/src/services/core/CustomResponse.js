export class CustomError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = 'CustomError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class CustomResponse {
  static send(res, data = null, message = 'OK', statusCode = 200) {
    return res.status(statusCode).json({ success: true, message, data });
  }
}
