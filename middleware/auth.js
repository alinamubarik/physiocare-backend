const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'No token provided / ٹوکن نہیں ملا' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid token / غلط ٹوکن' });
  }
};

const doctorMiddleware = (req, res, next) => {
  authMiddleware(req, res, () => {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ success: false, message: 'Doctor access only / صرف ڈاکٹر کے لیے' });
    }
    next();
  });
};

module.exports = { authMiddleware, doctorMiddleware };
