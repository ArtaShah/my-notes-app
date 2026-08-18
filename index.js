require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session); 
const bcrypt = require('bcrypt');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app = express();
const port = process.env.PORT || 3001;

app.set('trust proxy', 1); // Tells Express to trust Nginx

// Database connection
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

// GOOGLE AUTH CONFIG
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: "http://localhost:3001/auth/google/callback" 
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      let result = await pool.query('SELECT * FROM users WHERE google_id = $1', [profile.id]);
      
      if (result.rows.length === 0) {
        result = await pool.query(
          'INSERT INTO users (username, google_id) VALUES ($1, $2) RETURNING *',
          [profile.displayName, profile.id]
        );
      }
      return done(null, result.rows[0]);
    } catch (err) {
      console.error("Google Auth Error:", err);
      return done(err, null);
    }
  }
));

app.use(cors({
  origin: ['http://localhost:3000', 'https://artashah.ir'],
  credentials: true 
}));

app.use(express.json());

// CRITICAL FIX: Passport must be initialized to use Google Strategy
app.use(passport.initialize());

// Configure Session Middleware with Postgres Store
app.use(session({
  store: new pgSession({
    pool: pool,
    tableName: 'session'
  }),
  secret: process.env.SESSION_SECRET || 'super_secret_fallback_key',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,
    httpOnly: true,
    sameSite: 'lax', 
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
}));

const requireAuth = (req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  next();
};

// GOOGLE AUTH ROUTES
app.get('/auth/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

app.get('/auth/google/callback', 
  passport.authenticate('google', { session: false, failureRedirect: 'https://artashah.ir/login' }),
  (req, res) => {
    req.session.userId = req.user.id;
    req.session.save((err) => {
      if (err) {
        console.error("Session save error:", err);
        return res.redirect('http://localhost:3000/login?error=session');
      }
      res.redirect('http://localhost:3000');
    });
  }
);

// AUTHENTICATION ROUTES
app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  
  // CRITICAL FIX: Prevent bcrypt from crashing on empty passwords
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id, username',
      [username, hashedPassword]
    );
    
    req.session.userId = result.rows[0].id;

    req.session.save((err) => {
      if (err) {
        console.error("Session save error in register:", err);
        return res.status(500).json({ error: 'Failed to create session' });
      }
      res.status(201).json(result.rows[0]);
    });
  } catch (err) {
    // We will now see this in the terminal!
    console.error("REGISTER ERROR:", err); 
    res.status(500).json({ error: 'Error registering user. Username might exist.' });
  }
});

app.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    const user = result.rows[0];

    if (user && await bcrypt.compare(password, user.password)) {
      req.session.userId = user.id; 
      
      req.session.save((err) => {
        if (err) {
          console.error("Session save error in login:", err);
          return res.status(500).json({ error: 'Failed to save session' });
        }
        res.json({ id: user.id, username: user.username });
      });
    } else {
      res.status(401).json({ error: 'Invalid username or password' });
    }
  } catch (err) {
    console.error("LOGIN ERROR:", err);
    res.status(500).json({ error: 'Error logging in' });
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("LOGOUT ERROR:", err);
      return res.status(500).json({ error: 'Could not log out' });
    }
    res.clearCookie('connect.sid'); 
    res.json({ message: 'Logged out successfully' });
  });
});

app.get('/me', (req, res) => {
  if (req.session.userId) {
    res.json({ loggedIn: true, userId: req.session.userId });
  } else {
    res.status(401).json({ loggedIn: false }); 
  }
});

// PROTECTED NOTES ROUTES
app.get('/notes', requireAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50; // Limit defaults to 50
    const offset = (page - 1) * limit;

    // 1. Count total notes for this specific user
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM notes WHERE user_id = $1', 
      [req.session.userId]
    );
    const totalNotes = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalNotes / limit);

    // 2. Fetch only the notes for the current page
    const result = await pool.query(
      'SELECT * FROM notes WHERE user_id = $1 ORDER BY id DESC LIMIT $2 OFFSET $3', 
      [req.session.userId, limit, offset]
    );

    // 3. Send back the paginated structure the frontend now expects
    res.json({
      notes: result.rows,
      totalPages: totalPages,
      currentPage: page,
      totalNotes: totalNotes
    });
  } catch (err) {
    console.error("GET NOTES ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/notes', requireAuth, async (req, res) => {
  try {
    const { title, content } = req.body;
    const result = await pool.query(
      'INSERT INTO notes (title, content, user_id) VALUES ($1, $2, $3) RETURNING *',
      [title, content, req.session.userId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error("POST NOTE ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/notes/:id', requireAuth, async (req, res) => {
  const noteId = req.params.id;
  const { title, content } = req.body;
  try {
    const result = await pool.query(
      'UPDATE notes SET title = $1, content = $2 WHERE id = $3 AND user_id = $4 RETURNING *',
      [title, content, noteId, req.session.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Note not found or you do not have permission' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error("PUT NOTE ERROR:", err);
    res.status(500).json({ error: 'Server error while updating note' });
  }
});

app.delete('/notes/:id', requireAuth, async (req, res) => {
  const noteId = req.params.id;
  try {
    const result = await pool.query(
      'DELETE FROM notes WHERE id = $1 AND user_id = $2 RETURNING *',
      [noteId, req.session.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Note not found or you do not have permission' });
    }
    res.json({ message: 'Note deleted successfully', id: noteId });
  } catch (err) {
    console.error("DELETE NOTE ERROR:", err);
    res.status(500).json({ error: 'Server error while deleting note' });
  }
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});