const VenueBooking = require('../models/VenueBooking');

// Convert HH:MM to minutes from midnight
const timeToMinutes = (timeStr) => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Checks if a venue has any overlapping active bookings on a given date.
 * Overlap formula: (StartA < EndB) && (EndA > StartB)
 */
const checkVenueConflict = async ({ venueId, bookingDate, startTime, endTime, excludeBookingId = null }) => {
  const newStart = timeToMinutes(startTime);
  const newEnd = timeToMinutes(endTime);

  if (newEnd <= newStart) {
    return { conflict: true, reason: 'End time must be strictly after start time.' };
  }

  const query = {
    venue: venueId,
    bookingDate,
    status: { $in: ['Pending', 'Approved'] }
  };

  if (excludeBookingId) {
    query._id = { $ne: excludeBookingId };
  }

  const existingBookings = await VenueBooking.find(query).populate('teacher', 'name department').populate('event', 'title');

  const conflicts = existingBookings.filter((b) => {
    const bStart = timeToMinutes(b.startTime);
    const bEnd = timeToMinutes(b.endTime);
    return newStart < bEnd && newEnd > bStart;
  });

  if (conflicts.length > 0) {
    return {
      conflict: true,
      reason: `Venue is already booked during ${conflicts[0].startTime} - ${conflicts[0].endTime}.`,
      conflicts
    };
  }

  return { conflict: false, conflicts: [], existingBookings };
};

module.exports = { checkVenueConflict, timeToMinutes };
