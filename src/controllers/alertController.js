import { Alert } from '../models/Alert.js';
import { alertView } from '../views/alertView.js';
import { AppError } from '../middleware/errorHandler.js';
import { publish } from '../config/redis.js';

/**
 * CONTROLLER — Alert
 */
export const alertController = {
  /** GET /alerts  — active alerts for current user's context */
  async list(req, res) {
    const agencyId = req.user.role === 'admin' ? undefined : req.user.agencyId;
    const alerts = await Alert.findActive({ agencyId, role: req.user.role });
    res.json({ data: alertView.list(alerts) });
  },

  /** POST /alerts  (coordinator+ role required) */
  async create(req, res) {
    const { type, severity, title, message, isNetworkWide, targetRoles, expiresAt, resourceId } = req.body;

    // Only admins/managers can send network-wide alerts
    if (isNetworkWide && !['admin', 'manager'].includes(req.user.role)) {
      throw new AppError('Only managers and admins can send network-wide alerts', 403);
    }

    const alert = await Alert.create({
      agencyId:    req.user.agencyId,
      resourceId,
      type,
      severity,
      title,
      message,
      isNetworkWide: isNetworkWide ?? false,
      targetRoles,
      expiresAt,
      createdBy: req.user.id,
    });

    // Broadcast the alert in real time
    const channel = isNetworkWide ? 'alert:network' : `alert:agency:${req.user.agencyId}`;
    await publish(channel, alertView.detail({ ...alert, agency_name: null, created_by_name: req.user.name }));

    res.status(201).json({ data: alertView.detail(alert) });
  },

  /** POST /alerts/:id/acknowledge */
  async acknowledge(req, res) {
    const alert = await Alert.findById(req.params.id);
    if (!alert) throw new AppError('Alert not found', 404);

    await Alert.acknowledge(req.params.id, req.user.id);
    res.json({ message: 'Alert acknowledged' });
  },

  /** DELETE /alerts/:id  — expire/close alert */
  async expire(req, res) {
    const alert = await Alert.findById(req.params.id);
    if (!alert) throw new AppError('Alert not found', 404);

    // Only the creator's agency or admin can expire
    if (alert.agency_id !== req.user.agencyId && req.user.role !== 'admin') {
      throw new AppError('Cannot expire an alert from another agency', 403);
    }

    const expired = await Alert.expire(req.params.id);
    res.json({ data: alertView.detail(expired) });
  },
};
