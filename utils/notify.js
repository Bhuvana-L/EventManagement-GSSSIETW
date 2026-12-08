const Notification = require('../models/Notification');

const createNotification = async ({ recipientId, recipientRole, title, message, type = 'info', link = '' }) => {
  try {
    return await Notification.create({
      recipientId,
      recipientRole,
      title,
      message,
      type,
      link
    });
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }
};

module.exports = { createNotification };
