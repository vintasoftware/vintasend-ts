/**
 * `ContextGenerator.cleanUpContext`: what is stored as `contextUsed` once a notification is sent.
 *
 * The adapter always gets the full context. Only the stored copy is cleaned, and the raw one is
 * never stored when cleaning fails, nor kept around for a retry to reuse.
 *
 * All values below are synthetic.
 */

import { beforeEach, describe, expect, it, type Mocked, vi } from 'vitest';

import { VintaSendFactory } from '../../index';
import type { JsonObject } from '../../types/json-values';
import type { DatabaseNotification } from '../../types/notification';
import type { BaseLogger } from '../loggers/base-logger';
import { renderLogMessage } from '../loggers/log-message';
import type { BaseNotificationAdapter } from '../notification-adapters/base-notification-adapter';
import type { BaseNotificationBackend } from '../notification-backends/base-notification-backend';
import type { BaseNotificationQueueService } from '../notification-queue-service/base-notification-queue-service';

type AnyBackend = Mocked<BaseNotificationBackend<any>>;

const RAW_CONTEXT = {
  firstName: 'Jane Synthetic',
  verificationCode: '913377',
  greeting: 'Hello',
};
const CLEANED_CONTEXT = { firstName: '[redacted]', greeting: 'Hello' };
const PARAMS = { userId: 'user-1' };

function makeNotification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'notification-1',
    userId: 'user-1',
    notificationType: 'EMAIL',
    title: 'Verify your email',
    bodyTemplate: 'verify',
    contextName: 'verification',
    contextParameters: PARAMS,
    sendAfter: null,
    subjectTemplate: null,
    status: 'PENDING_SEND',
    contextUsed: null,
    extraParams: null,
    tenant: null,
    adapterUsed: null,
    sentAt: null,
    readAt: null,
    gitCommitSha: null,
    ...overrides,
  } as unknown as DatabaseNotification<any>;
}

/** A backend keeping one notification, so a later read sees what earlier writes stored. */
function makeBackend(stored: DatabaseNotification<any> = makeNotification()): AnyBackend {
  let current = { ...stored } as DatabaseNotification<any>;
  const write = (patch: object) => {
    current = { ...current, ...patch };
    return { ...current };
  };
  return {
    getNotification: vi.fn().mockImplementation(async () => ({ ...current })),
    getOneOffNotification: vi.fn().mockResolvedValue(null),
    persistNotification: vi
      .fn()
      .mockImplementation(async (input: object) =>
        makeNotification({ ...input, id: 'notification-2' }),
      ),
    persistNotificationUpdate: vi
      .fn()
      .mockImplementation(async (_id: unknown, update: object) => write(update)),
    requeueNotification: vi
      .fn()
      .mockImplementation(async () => write({ status: 'PENDING_SEND', sentAt: null })),
    markAsSent: vi.fn().mockImplementation(async () => write({ status: 'SENT' })),
    markAsFailed: vi.fn().mockImplementation(async () => write({ status: 'FAILED' })),
    storeAdapterAndContextUsed: vi
      .fn()
      .mockImplementation(async (_id: unknown, adapterUsed: string, contextUsed: JsonObject) =>
        write({ adapterUsed, contextUsed }),
      ),
    getBackendIdentifier: () => 'primary',
  } as unknown as AnyBackend;
}

function makeAdapter(enqueueNotifications = false): Mocked<BaseNotificationAdapter<any, any>> {
  return {
    notificationType: 'EMAIL',
    key: 'test-adapter',
    enqueueNotifications,
    send: vi.fn().mockResolvedValue(undefined),
    injectBackend: vi.fn(),
    injectLogger: vi.fn(),
    supportsAttachments: false,
    getTemplateRenderer: () => null,
  } as unknown as Mocked<BaseNotificationAdapter<any, any>>;
}

const logger: Mocked<BaseLogger> = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const queueService: Mocked<BaseNotificationQueueService<any>> = {
  enqueueNotification: vi.fn().mockResolvedValue(undefined),
};

function renderedLogLines(): string[] {
  return [...logger.info.mock.calls, ...logger.warn.mock.calls, ...logger.error.mock.calls].map(
    ([message]) => renderLogMessage(message),
  );
}

describe('ContextGenerator.cleanUpContext', () => {
  const generate = vi.fn();
  const cleanUpContext = vi.fn();
  const contextGenerators = {
    verification: { generate, cleanUpContext },
    plain: { generate },
  };

  function makeService(
    adapter: BaseNotificationAdapter<any, any>,
    backend: AnyBackend,
    withQueue = false,
  ) {
    return new VintaSendFactory<any>().create(
      [adapter],
      backend,
      logger,
      contextGenerators,
      withQueue ? queueService : undefined,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    generate.mockReset().mockResolvedValue(RAW_CONTEXT);
    cleanUpContext.mockReset().mockResolvedValue(CLEANED_CONTEXT);
  });

  describe('send', () => {
    it('sends the full context and stores the cleaned one', async () => {
      const adapter = makeAdapter();
      const backend = makeBackend();

      await makeService(adapter, backend).send(makeNotification());

      expect(adapter.send).toHaveBeenCalledWith(expect.anything(), RAW_CONTEXT);
      expect(cleanUpContext).toHaveBeenCalledWith(RAW_CONTEXT, PARAMS);
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('accepts a synchronous cleanUpContext', async () => {
      cleanUpContext.mockReset().mockReturnValue(CLEANED_CONTEXT);
      const backend = makeBackend();

      await makeService(makeAdapter(), backend).send(makeNotification());

      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('cleans a context that was given on the notification too', async () => {
      const adapter = makeAdapter();
      const backend = makeBackend();

      await makeService(adapter, backend).send(makeNotification({ contextUsed: RAW_CONTEXT }));

      expect(generate).not.toHaveBeenCalled();
      expect(adapter.send).toHaveBeenCalledWith(expect.anything(), RAW_CONTEXT);
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('stores the context unchanged for a generator without cleanUpContext', async () => {
      const backend = makeBackend();

      await makeService(makeAdapter(), backend).send(makeNotification({ contextName: 'plain' }));

      expect(cleanUpContext).not.toHaveBeenCalled();
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        RAW_CONTEXT,
      );
    });

    it('stores no context, and still marks the notification sent, when cleaning fails', async () => {
      cleanUpContext.mockReset().mockRejectedValue(new Error('Cannot redact Jane Synthetic'));
      const backend = makeBackend();

      await makeService(makeAdapter(), backend).send(makeNotification());

      expect(backend.storeAdapterAndContextUsed).not.toHaveBeenCalled();
      expect(backend.markAsSent).toHaveBeenCalled();
      const lines = renderedLogLines();
      expect(lines).toContain(
        'Error cleaning up context for notification notification-1, so no context was stored: Error',
      );
      for (const line of lines) {
        expect(line).not.toContain('Jane Synthetic');
        expect(line).not.toContain('913377');
      }
    });
  });

  describe('delayedSend', () => {
    it('stores the cleaned context after a successful send', async () => {
      const adapter = makeAdapter(true);
      const backend = makeBackend();

      await makeService(adapter, backend, true).delayedSend('notification-1');

      expect(adapter.send).toHaveBeenCalledWith(expect.anything(), RAW_CONTEXT);
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('stores no context after a failed send, so a requeue generates it again', async () => {
      const adapter = makeAdapter(true);
      adapter.send.mockRejectedValueOnce(new Error('Provider down'));
      const backend = makeBackend();
      const service = makeService(adapter, backend, true);

      await service.delayedSend('notification-1');

      expect(backend.markAsFailed).toHaveBeenCalled();
      expect(cleanUpContext).not.toHaveBeenCalled();
      expect(backend.storeAdapterAndContextUsed).not.toHaveBeenCalled();

      // The requeue hands the notification to the queue; the worker runs `delayedSend` again.
      await service.requeueNotification('notification-1');
      expect(queueService.enqueueNotification).toHaveBeenCalledWith('notification-1');
      await service.delayedSend('notification-1');

      expect(generate).toHaveBeenCalledTimes(2);
      expect(adapter.send).toHaveBeenLastCalledWith(expect.anything(), RAW_CONTEXT);
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('keeps storing the context after a failed send for a generator without cleanUpContext', async () => {
      const adapter = makeAdapter(true);
      adapter.send.mockRejectedValueOnce(new Error('Provider down'));
      const backend = makeBackend(makeNotification({ contextName: 'plain' }));

      await makeService(adapter, backend, true).delayedSend('notification-1');

      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-1',
        'test-adapter',
        RAW_CONTEXT,
      );
    });
  });

  describe('resendNotification', () => {
    it('does not persist a fresh, uncleaned context on the new notification', async () => {
      const backend = makeBackend(
        makeNotification({ status: 'SENT', contextUsed: CLEANED_CONTEXT }),
      );

      const resent = await makeService(makeAdapter(), backend).resendNotification('notification-1');
      // `resendNotification` starts the send without awaiting it.
      await vi.waitFor(() => expect(backend.storeAdapterAndContextUsed).toHaveBeenCalled());

      expect(resent?.id).toBe('notification-2');
      const persisted = backend.persistNotification.mock.calls[0][0];
      expect(persisted).not.toHaveProperty('contextUsed');
      expect(backend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        'notification-2',
        'test-adapter',
        CLEANED_CONTEXT,
      );
    });

    it('still persists the fresh context for a generator without cleanUpContext', async () => {
      const backend = makeBackend(makeNotification({ status: 'SENT', contextName: 'plain' }));

      await makeService(makeAdapter(), backend).resendNotification('notification-1');

      expect(backend.persistNotification).toHaveBeenCalledWith(
        expect.objectContaining({ contextUsed: RAW_CONTEXT }),
      );
    });
  });
});
