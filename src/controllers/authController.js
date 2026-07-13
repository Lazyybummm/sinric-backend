const userService = require('../services/userService');

async function signup(req, res) {
    try {
        const { name, email, phone_number, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Name, email, and password are required' });
        }

        const existingUser = await userService.findByEmailOrPhone(email, phone_number);
        if (existingUser) {
            return res.status(409).json({ error: 'User with this email or phone already exists' });
        }

        const user = await userService.createUser({ name, email, phone_number, password });
        const token = userService.signJwt(user.id, user.email);

        res.status(201).json({ message: 'User created successfully', token, user });
    } catch (error) {
        console.error('Signup error:', error);
        res.status(500).json({ error: 'Failed to create user' });
    }
}

async function login(req, res) {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        const user = await userService.findByEmailWithPassword(email);
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const validPassword = await userService.verifyPassword(password, user.password_hash);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        await userService.touchLastLogin(user.id);
        const token = userService.signJwt(user.id, user.email);

        await userService.logActivity(user.id, 'login', { ip: req.ip, userAgent: req.headers['user-agent'] });

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone_number: user.phone_number,
                uid: user.uid,
            },
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
}

module.exports = { signup, login };
