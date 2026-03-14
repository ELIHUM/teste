import { Resource } from '../models/Resource.js';
import { resourceView } from '../views/resourceView.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * CONTROLLER — Resource
 */
export const resourceController = {
  /** GET /resources  (with optional ?agencyId=&type= filters) */
  async list(req, res) {
    const { agencyId, type } = req.query;
    const resources = await Resource.findAll({ agencyId, type });
    res.json({ data: resourceView.list(resources) });
  },

  /** GET /resources/search?term=&type=&genderServed=&acceptsPets=&requiresNoId= */
  async search(req, res) {
    const { term, type, genderServed, acceptsPets, requiresNoId } = req.query;
    const results = await Resource.search({
      term,
      type,
      genderServed,
      acceptsPets:  acceptsPets === 'true' ? true : undefined,
      requiresNoId: requiresNoId === 'true' ? true : undefined,
    });
    res.json({ data: resourceView.list(results) });
  },

  /** GET /resources/:id */
  async get(req, res) {
    const resource = await Resource.findById(req.params.id);
    if (!resource) throw new AppError('Resource not found', 404);
    res.json({ data: resourceView.detail(resource) });
  },

  /** POST /resources  (manager+) */
  async create(req, res) {
    // Non-admins can only create resources for their own agency
    const agencyId = req.user.role === 'admin'
      ? (req.body.agencyId ?? req.user.agencyId)
      : req.user.agencyId;

    const resource = await Resource.create({ ...req.body, agencyId });
    res.status(201).json({ data: resourceView.detail(resource) });
  },

  /** PATCH /resources/:id  (manager+, own agency) */
  async update(req, res) {
    const resource = await Resource.findById(req.params.id);
    if (!resource) throw new AppError('Resource not found', 404);

    if (req.user.role !== 'admin' && resource.agency_id !== req.user.agencyId) {
      throw new AppError('You can only update resources belonging to your agency', 403);
    }

    const updated = await Resource.update(req.params.id, req.body);
    res.json({ data: resourceView.detail(updated) });
  },
};
