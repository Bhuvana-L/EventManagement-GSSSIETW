const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
  event:   { type: mongoose.Schema.Types.ObjectId, ref: 'Event',   required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  // Standard ratings (kept for backward compat)
  overallRating:      { type: Number, min: 1, max: 5, default: 5 },
  organizationRating: { type: Number, min: 1, max: 5, default: 5 },
  contentQuality:     { type: Number, min: 1, max: 5, default: 5 },
  speakerRating:      { type: Number, min: 1, max: 5, default: 5 },
  venueRating:        { type: Number, min: 1, max: 5, default: 5 },
  suggestions:        { type: String, default: '' },
  comments:           { type: String, default: '' },
  // Dynamic form responses
  formResponses:      { type: Map, of: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

feedbackSchema.index({ event: 1, student: 1 }, { unique: true });
module.exports = mongoose.model('Feedback', feedbackSchema);
