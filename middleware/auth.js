const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');

const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_college_jwt_key_2026_change_me');
    let user = null;

    if (decoded.role === 'admin') {
      user = await Admin.findById(decoded.id).select('-password');
    } else if (decoded.role === 'teacher') {
      user = await Teacher.findById(decoded.id).select('-password');
      if (user && !user.isActive) {
        return res.status(403).json({ success: false, message: 'Teacher account is deactivated. Contact Admin.' });
      }
    } else if (decoded.role === 'student') {
      user = await Student.findById(decoded.id).select('-password');
      if (user && !user.isActive) {
        return res.status(403).json({ success: false, message: 'Student account is deactivated. Contact Admin.' });
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found or invalid token' });
    }

    req.user = user;
    req.userRole = decoded.role;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.userRole)) {
      return res.status(403).json({
        success: false,
        message: `Role (${req.userRole}) is not authorized to access this resource`
      });
    }
    next();
  };
};

module.exports = { protect, authorize };
