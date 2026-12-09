import Fastify from 'fastify';
import type {
    RegisterType,
    ConfirmEmailType,
    LoginType,
    LogoutType,
    MeType,
    RefreshTokenType,
    ResetPasswordType,
    ForgotPasswordType
} from '../common/schemas/index.js';
import { getEM } from '../db/index.js';
import { User } from '../models/user.model.js';
import argon2 from 'argon2';
import {
    createConfirmationUrl,
    createForgotPasswordUrl,
    sendEmail
} from '../services/mail.js';
import { redis } from '../common/redis.js';
import {
    __prod__,
    CONFIRMATION_PREFIX,
    COOKIE_NAME,
    FORGOT_PASSWORD_PREFIX
} from '../common/constants/index.js';
import {
    createAccessToken,
    createRefreshToken,
    type RefreshTokenPayload
} from '../services/token.js';
import jwt from 'jsonwebtoken';
import { raw } from '@mikro-orm/core';

// POST /api/auth/register
export const postRegister: Fastify.RouteHandler<RegisterType> = async (
    req,
    reply
) => {
    try {
        const { username, email, password } = req.body;
        const em = await getEM();

        // check if username already taken
        const usernameExists = await em.findOne(User, { username });
        if (usernameExists) {
            return reply.status(400).send({
                ok: false,
                errors: [
                    {
                        field: 'username',
                        message: 'username alreay taken'
                    }
                ]
            });
        }

        // check if user already exists in DB
        const user = await em.findOne(User, { email });
        if (user) {
            return reply.status(400).send({
                ok: false,
                errors: [
                    {
                        field: 'email',
                        message: 'email already in use'
                    }
                ]
            });
        }

        // password hashing
        const passwordHash = await argon2.hash(password);

        // save user to DB
        const newUser = em.create(User, {
            username,
            email,
            passwordHash
        });
        await em.persistAndFlush(newUser);

        // send confirmation email
        const url = await createConfirmationUrl(newUser.id);
        await sendEmail(email, url, 'Email Verification | Online Judge');

        return reply.status(201).send({ ok: true });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/confirm-email/:token
export const postConfirmEmail: Fastify.RouteHandler<ConfirmEmailType> = async (
    req,
    reply
) => {
    try {
        // validation
        const token = req.params.token;
        if (!token) {
            return reply.status(400).send({
                ok: false,
                errors: [
                    {
                        field: 'token',
                        message: 'token is required'
                    }
                ]
            });
        }

        const em = await getEM();

        // check if token exists in redis
        const userId = await redis.get(CONFIRMATION_PREFIX + token);
        if (!userId) return reply.status(400).send({ ok: false });

        // check if user exists
        const user = await em.findOne(User, { id: parseInt(userId, 10) });
        if (!user) {
            return reply.status(400).send({ ok: false });
        }

        // verify the user
        const count = await em.nativeUpdate(
            User,
            { id: user.id },
            { emailVerified: true }
        );

        // check if no user is updated
        if (count === 0) return reply.status(400).send({ ok: false });

        // delete token from redis
        await redis.del(CONFIRMATION_PREFIX + token);

        return reply.status(200).send({ ok: true });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/login
export const postLogin: Fastify.RouteHandler<LoginType> = async (
    req,
    reply
) => {
    try {
        const { email, password } = req.body;
        const em = await getEM();

        // check if user exists
        const user = await em.findOne(User, { email });
        if (!user) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'email', message: 'user not found' }]
            });
        }

        // check if password is correct
        const isMatch = await argon2.verify(user.passwordHash, password);
        if (!isMatch) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'password', message: 'wrong password' }]
            });
        }

        // check if user is verified
        if (!user.emailVerified) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'email', message: 'please verify the email' }]
            });
        }

        // create access and refresh tokens
        const accessToken = createAccessToken(user);
        const refreshToken = createRefreshToken(user);

        return reply
            .status(200)
            .setCookie(COOKIE_NAME, refreshToken, {
                httpOnly: true,
                sameSite: 'lax',
                secure: __prod__,
                domain: __prod__
                    ? process.env.COOKIE_DOMAIN!
                    : (undefined as any),
                path: '/'
            })
            .send({ accessToken });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/logout
export const postLogout: Fastify.RouteHandler<LogoutType> = async (
    req,
    reply
) => {
    try {
        // increment token version on logout
        const em = await getEM();
        const user = await em.findOne(User, { id: req.userId! });
        await em
            .createQueryBuilder(User)
            .update({
                tokenVersion: raw('token_version + 1')
            })
            .where({ id: user!.id })
            .execute();

        reply
            .clearCookie(COOKIE_NAME, {
                httpOnly: true,
                sameSite: 'lax',
                secure: __prod__,
                domain: __prod__
                    ? process.env.COOKIE_DOMAIN!
                    : (undefined as any),
                path: '/'
            })
            .status(200)
            .send({ ok: true });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// GET /api/auth/me
export const getMe: Fastify.RouteHandler<MeType> = async (req, reply) => {
    try {
        const em = await getEM();

        const user = await em.findOne(User, { id: req.userId! });

        if (!user) {
            return reply.status(404).send({
                ok: false,
                errors: [
                    {
                        field: 'user',
                        message: 'User not found'
                    }
                ]
            });
        }

        // @ts-ignore
        return reply.status(200).send(user);
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/forgot-password
export const postForgotPassword: Fastify.RouteHandler<
    ForgotPasswordType
> = async (req, reply) => {
    try {
        const { email } = req.body;
        const em = await getEM();

        // check if user exists
        const user = await em.findOne(User, { email });
        if (!user) {
            return reply.status(200).send({ ok: true });
        }

        // send reset password email
        const url = await createForgotPasswordUrl(user.id);
        await sendEmail(email, url, 'Forgot Password | Online Judge');

        return reply.status(200).send({ ok: true });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/reset-password/:token
export const postResetPassword: Fastify.RouteHandler<
    ResetPasswordType
> = async (req, reply) => {
    try {
        const token = req.params.token;
        const { password } = req.body;
        const em = await getEM();

        if (!token || !password) return reply.status(400).send({ ok: false });

        // check if token exists in redis
        const userId = await redis.get(FORGOT_PASSWORD_PREFIX + token);
        if (!userId) return reply.status(400).send({ ok: false });

        // check if user exists for the userId
        const user = await em.findOne(User, { id: parseInt(userId, 10) });
        if (!user) return reply.status(400).send({ ok: false });

        // password hashing
        const passwordHash = await argon2.hash(password);
        // update the password
        const count = await em.nativeUpdate(
            User,
            { id: user.id },
            { passwordHash }
        );

        // check if any user's password was updated
        if (count === 0) return reply.status(400).send({ ok: false });

        // increment token version
        await em
            .createQueryBuilder(User)
            .update({
                tokenVersion: raw('token_version + 1')
            })
            .where({ id: user.id })
            .execute();

        // delete token from redis
        await redis.del(FORGOT_PASSWORD_PREFIX + token);

        return reply.status(200).send({ ok: true });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};

// POST /api/auth/refresh_token
export const postRefreshToken: Fastify.RouteHandler<RefreshTokenType> = async (
    req,
    reply
) => {
    try {
        const em = await getEM();
        const token = req.cookies[COOKIE_NAME];

        const secret = process.env.REFRESH_TOKEN_SECRET;

        // check if token exists
        if (!token) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'token', message: 'token is required' }]
            });
        }

        let payload: RefreshTokenPayload | null = null;

        try {
            // decode the token
            payload = jwt.verify(token, secret) as RefreshTokenPayload;
        } catch (error) {
            console.error(error);
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'token', message: 'invalid token' }]
            });
        }

        // check if user exists
        const user = await em.findOne(User, { id: payload.userId });
        if (!user) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'token', message: 'invalid token' }]
            });
        }

        // check if token version of user and jwt are equal
        if (user.tokenVersion !== payload.tokenVersion) {
            return reply.status(400).send({
                ok: false,
                errors: [{ field: 'token', message: 'invalid token' }]
            });
        }

        // send access and refresh tokens
        const accessToken = createAccessToken(user);
        const refreshToken = createRefreshToken(user);

        return reply
            .status(200)
            .setCookie(COOKIE_NAME, refreshToken, {
                httpOnly: true,
                sameSite: 'lax',
                secure: __prod__,
                domain: __prod__
                    ? process.env.COOKIE_DOMAIN!
                    : (undefined as any),
                path: '/'
            })
            .send({ accessToken });
    } catch (error) {
        req.log.error(error);
        return reply.status(500).send({
            ok: false,
            errors: [
                {
                    field: 'INTERNAL_SERVER_ERROR',
                    message: 'INTERNAL_SERVER_ERROR'
                }
            ]
        });
    }
};
