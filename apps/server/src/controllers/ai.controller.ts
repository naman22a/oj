import Fastify from 'fastify';
import type { ExplainErrorType } from '../common/schemas/index.ts';
import axios from 'axios';

export const explainError: Fastify.RouteHandler<ExplainErrorType> = async (
    req,
    reply
) => {
    try {
        console.log(`${process.env.AI_SERVICE_URL}/internal/explain`);
        const result = await axios.post(
            `${process.env.AI_SERVICE_URL}/internal/explain`,
            req.body
        );

        return reply.status(200).send(result.data);
    } catch (error) {
        console.error(error);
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
