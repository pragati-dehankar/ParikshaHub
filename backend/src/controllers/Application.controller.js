import { asyncHandler } from '@/helpers/app.helpers.js';
import { CustomResponse } from '@/services/core/CustomResponse.js';
import { ApplicationService } from '@/services/Application.service.js';

export class ApplicationController {
  static register = asyncHandler(async (req, res) => {
    const photoUrl = req.files.photo.url;
    const { application, created } = await ApplicationService.register(req.body, photoUrl);
    return CustomResponse.send(
      res,
      application,
      created ? 'Application submitted' : 'Application already exists',
      created ? 201 : 200,
    );
  });

  static getById = asyncHandler(async (req, res) =>
    CustomResponse.send(res, await ApplicationService.getById(req.params.id)),
  );

  static updatePhoto = asyncHandler(async (req, res) =>
    CustomResponse.send(
      res,
      await ApplicationService.updatePhoto(req.params.id, req.files.photo.url),
      'Photo updated',
    ),
  );
}
