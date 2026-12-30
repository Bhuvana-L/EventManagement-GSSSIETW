const isEventStartReached = (event) => {
  if (!event.eventDate || !event.startTime) {
    return false;
  }

  const date = String(event.eventDate).trim();
  const time = String(event.startTime).trim();

  // Expected formats: YYYY-MM-DD and HH:mm or HH:mm:ss
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(time)) {
    return false;
  }

  const normalizedTime = time.length === 5
    ? `${time}:00`
    : time;

  // Interpret the scheduled time as Indian Standard Time.
  const scheduledStart = new Date(
    `${date}T${normalizedTime}+05:30`
  );

  if (Number.isNaN(scheduledStart.getTime())) {
    return false;
  }

  return Date.now() >= scheduledStart.getTime();
};

module.exports = { isEventStartReached };