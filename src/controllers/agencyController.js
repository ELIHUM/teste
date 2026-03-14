import { Agency } from '../models/Agency.js';
import { agencyView } from '../views/agencyView.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * CONTROLLER — Agency
 * Orchestrates Model reads/writes and delegates formatting to Views.
 * No SQL here. No response object construction here.
 */
export const agencyController = {
  /** GET /agencies */
  async list(req, res) {
    const includeInactive = req.query.includeInactive === 'true'
      && req.user.role === 'admin';

    const agencies = await Agency.findAll({ includeInactive });
    res.json({ data: agencyView.list(agencies) });
  },

  /** GET /agencies/:id */
  async get(req, res) {
    const agency = await Agency.findById(req.params.id);
    if (!agency) throw new AppError('Agency not found', 404);
    res.json({ data: agencyView.detail(agency) });
  },

  /** POST /agencies  (admin only) */
  async create(req, res) {
    const {
      name, shortCode, type, address, latitude, longitude,
      phone, email, website, hifsOrgId, metadata,
    } = req.body;

    const existing = await Agency.findByShortCode(shortCode);
    if (existing) throw new AppError(`Short code "${shortCode}" already in use`, 409);

    const agency = await Agency.create({
      name, shortCode, type, address, latitude, longitude,
      phone, email, website, hifsOrgId, metadata,
    });

    res.status(201).json({ data: agencyView.detail(agency) });
  },

  /** PATCH /agencies/:id  (admin only) */
  async update(req, res) {
    const agency = await Agency.findById(req.params.id);
    if (!agency) throw new AppError('Agency not found', 404);

    const updated = await Agency.update(req.params.id, req.body);
    res.json({ data: agencyView.detail(updated) });
  },

  /** DELETE /agencies/:id  (soft-delete, admin only) */
  async deactivate(req, res) {
    const agency = await Agency.findById(req.params.id);
    if (!agency) throw new AppError('Agency not found', 404);

    await Agency.deactivate(req.params.id);
    res.json({ message: 'Agency deactivated' });
  },
};
