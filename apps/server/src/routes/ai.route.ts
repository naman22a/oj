import type {
    FastifyInstance,
    RawServerDefault,
    RawRequestDefaultExpression,
    RawReplyDefaultExpression,
    FastifyBaseLogger
} from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { authGuard } from '../middleware/auth.middleware.ts';
import { ExplainErrorSchema } from '../common/schemas/index.ts';
import { explainError } from '../controllers/ai.controller.ts';

export type FastifyTypeBox = FastifyInstance<
    RawServerDefault,
    RawRequestDefaultExpression,
    RawReplyDefaultExpression,
    FastifyBaseLogger,
    TypeBoxTypeProvider
>;

export default (
    fastify: FastifyTypeBox,
    _opts: {
        prefix: string;
    },
    done: (err?: Error) => void
) => {
    // protected routes
    fastify.addHook('preHandler', authGuard);

    fastify.post(
        '/explain-error',
        { schema: ExplainErrorSchema },
        explainError
    );

    done();
};
