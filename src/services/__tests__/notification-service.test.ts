import { beforeEach, describe, expect, it, type Mocked, vi } from 'vitest';
import { VintaSendFactory } from '../../index';
import type { DatabaseNotification } from '../../types/notification';
import type { BaseGitCommitShaProvider } from '../git-commit-sha/base-git-commit-sha-provider';
import type { BaseLogger } from '../loggers/base-logger';
import { logMessageMatching, renderLogMessage } from '../loggers/log-message';
import type { BaseNotificationAdapter } from '../notification-adapters/base-notification-adapter';
import type { BaseNotificationBackend } from '../notification-backends/base-notification-backend';
import type { BaseNotificationQueueService } from '../notification-queue-service/base-notification-queue-service';
import type { BaseNotificationReplicationQueueService } from '../notification-queue-service/base-notification-replication-queue-service';
import type { BaseEmailTemplateRenderer } from '../notification-template-renderers/base-email-template-renderer';

// Mock implementations
const mockBackend: Mocked<BaseNotificationBackend<any>> = {
  persistNotification: vi.fn(),
  persistNotificationUpdate: vi.fn(),
  getAllFutureNotifications: vi.fn(),
  getAllFutureNotificationsFromUser: vi.fn(),
  getFutureNotificationsFromUser: vi.fn(),
  getFutureNotifications: vi.fn(),
  getAllPendingNotifications: vi.fn(),
  getPendingNotifications: vi.fn(),
  getNotification: vi.fn(),
  markAsRead: vi.fn(),
  filterAllInAppUnreadNotifications: vi.fn(),
  cancelNotification: vi.fn(),
  markAsSent: vi.fn(),
  markAsFailed: vi.fn(),
  storeAdapterAndContextUsed: vi.fn(),
  getUserEmailFromNotification: vi.fn(),
  filterInAppUnreadNotifications: vi.fn(),
  filterNotifications: vi.fn(),
  bulkPersistNotifications: vi.fn(),
  getAllNotifications: vi.fn(),
  getNotifications: vi.fn(),
  persistOneOffNotification: vi.fn(),
  persistOneOffNotificationUpdate: vi.fn(),
  getOneOffNotification: vi.fn(),
  getAllOneOffNotifications: vi.fn(),
  getOneOffNotifications: vi.fn(),

  // Attachment methods
  storeAttachmentFileRecord: vi.fn().mockResolvedValue(undefined),
  getAttachmentFileRecord: vi.fn().mockResolvedValue(null),
  getAttachmentFile: vi.fn().mockResolvedValue(null),
  findAttachmentFileByChecksum: vi.fn().mockResolvedValue(null),
  deleteAttachmentFile: vi.fn().mockResolvedValue(undefined),
  getOrphanedAttachmentFiles: vi.fn().mockResolvedValue([]),
  getAttachments: vi.fn().mockResolvedValue([]),
  deleteNotificationAttachment: vi.fn().mockResolvedValue(undefined),
};

const mockTemplateRenderer: Mocked<BaseEmailTemplateRenderer<any>> = {
  logger: null,
  render: vi.fn(),
  renderFromTemplateContent: vi.fn(),
  injectLogger: vi.fn(),
};

const mockLogger: Mocked<BaseLogger> = {
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
};

const mockAdapter: Mocked<BaseNotificationAdapter<any, any>> = {
  notificationType: 'EMAIL',
  key: 'test-adapter',
  enqueueNotifications: false,
  send: vi.fn(),
  injectBackend: vi.fn(),
  injectLogger: vi.fn(),
  backend: mockBackend,
  templateRenderer: mockTemplateRenderer,
  logger: mockLogger,
  supportsAttachments: false,
  getTemplateRenderer: () => mockTemplateRenderer,
} as any;

const mockQueueService: Mocked<BaseNotificationQueueService<any>> = {
  enqueueNotification: vi.fn(),
};

const mockReplicationQueueService: Mocked<BaseNotificationReplicationQueueService<any>> = {
  enqueueReplication: vi.fn(),
};

const mockGitCommitShaProvider: Mocked<BaseGitCommitShaProvider> = {
  getCurrentGitCommitSha: vi.fn(),
};

const notificationContextgenerators = {
  testContext: {
    generate: vi.fn(),
  },
};

type Config = {
  ContextMap: typeof notificationContextgenerators;
  NotificationIdType: string;
  UserIdType: string;
};

describe('NotificationService', () => {
  let service: ReturnType<VintaSendFactory<Config>['create']>;
  let mockNotification: DatabaseNotification<any> = {
    id: '123',
    notificationType: 'EMAIL' as const,
    contextName: 'testContext',
    contextParameters: {},
    userId: '456',
    title: 'Test Notification',
    bodyTemplate: '/path/to/template',
    subjectTemplate: '/path/to/subject',
    extraParams: {},
    tenant: null,
    contextUsed: null,
    adapterUsed: null,
    status: 'PENDING_SEND' as const,
    sentAt: null,
    readAt: null,
    sendAfter: new Date(),
    gitCommitSha: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGitCommitShaProvider.getCurrentGitCommitSha.mockReset();
    service = new VintaSendFactory<Config>().create(
      [mockAdapter],
      mockBackend,
      mockLogger,
      notificationContextgenerators,
    );
    mockNotification = {
      id: '123',
      notificationType: 'EMAIL' as const,
      contextName: 'testContext',
      contextParameters: {},
      userId: '456',
      title: 'Test Notification',
      bodyTemplate: '/path/to/template',
      subjectTemplate: '/path/to/subject',
      extraParams: {},
      tenant: null,
      contextUsed: null,
      adapterUsed: null,
      status: 'PENDING_SEND' as const,
      sentAt: null,
      readAt: null,
      sendAfter: new Date(),
      gitCommitSha: null,
    };
  });

  describe('send', () => {
    it('should successfully send a notification', async () => {
      notificationContextgenerators.testContext.generate.mockReturnValue({});

      await service.send(mockNotification);

      expect(mockAdapter.send).toHaveBeenCalledWith(mockNotification, {});
      expect(mockBackend.markAsSent).toHaveBeenCalledWith('123', true);
      expect(mockLogger.error).not.toHaveBeenCalled();
    });

    it('should handle missing adapter', async () => {
      const invalidNotification = { ...mockNotification, notificationType: 'invalid' };
      await service.send(invalidNotification as unknown as DatabaseNotification<any>);

      expect(mockLogger.error).toHaveBeenCalled();
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });

    it('should handle context generation failure', async () => {
      const error = new Error('Context generation failed');
      notificationContextgenerators.testContext.generate.mockRejectedValue(error);

      await service.send(mockNotification);

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(`Error getting context for notification ${mockNotification.id}: Error`),
      );
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });

    it('should keep error messages from context generators and adapters out of the logger', async () => {
      notificationContextgenerators.testContext.generate.mockRejectedValueOnce(
        new Error('No chart for Jane Synthetic, DOB 1970-01-01'),
      );
      await service.send(mockNotification);

      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockAdapter.send.mockRejectedValueOnce(
        new Error('Provider rejected jane.synthetic@example.com'),
      );
      await service.send(mockNotification);

      const rendered = [
        ...mockLogger.info.mock.calls,
        ...mockLogger.warn.mock.calls,
        ...mockLogger.error.mock.calls,
      ].map(([message]) => renderLogMessage(message));
      expect(rendered.length).toBeGreaterThan(0);
      for (const line of rendered) {
        expect(line).not.toContain('Jane Synthetic');
        expect(line).not.toContain('jane.synthetic@example.com');
      }
    });

    it('should throw error when notification has no ID', async () => {
      const { id: _id, ...notificationWithoutId } = mockNotification;

      // @ts-expect-error - testing invalid input
      await expect(service.send(notificationWithoutId)).rejects.toThrow(
        "Notification wasn't created in the database",
      );
    });

    it('should handle queue service integration with enqueue adapter', async () => {
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [{ ...mockAdapter, enqueueNotifications: true } as any],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      await serviceWithQueue.send(mockNotification);

      expect(mockQueueService.enqueueNotification).toHaveBeenCalledWith(mockNotification.id);
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });

    it('should handle errors when marking as sent', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockBackend.markAsSent.mockRejectedValue(new Error('Database error'));

      await service.send(mockNotification);

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error marking notification 123 as sent')),
      );
    });

    it('should handle missing queue service for distributed adapter', async () => {
      const serviceWithDistributedAdapter = new VintaSendFactory<Config>().create(
        [{ ...mockAdapter, enqueueNotifications: true } as any],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
      );

      await serviceWithDistributedAdapter.send(mockNotification);

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Distributed adapter found but no queue service provided'),
      );
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });

    it('should handle queue service enqueue error', async () => {
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [{ ...mockAdapter, enqueueNotifications: true } as any],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      mockQueueService.enqueueNotification.mockRejectedValue(new Error('Queue error'));

      await serviceWithQueue.send(mockNotification);

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error enqueuing notification')),
      );
    });

    it('should handle error storing context', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockBackend.storeAdapterAndContextUsed.mockRejectedValue(new Error('Storage error'));

      await service.send(mockNotification);

      expect(mockAdapter.send).toHaveBeenCalled();
      expect(mockBackend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        mockNotification.id,
        'test-adapter',
        {},
      );
      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(
          expect.stringContaining('Error storing adapter and context for notification'),
        ),
      );
    });

    it('should handle failed storage of context and continue execution', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockBackend.storeAdapterAndContextUsed.mockRejectedValue(
        new Error('Failed to store context'),
      );

      await service.send(mockNotification);

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(
          expect.stringContaining('Error storing adapter and context for notification'),
        ),
      );
      // Should still complete the send operation
      expect(mockAdapter.send).toHaveBeenCalled();
      expect(mockBackend.markAsSent).toHaveBeenCalled();
    });

    it('should store null context as empty object', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue(null);

      await service.send(mockNotification);

      expect(mockBackend.storeAdapterAndContextUsed).toHaveBeenCalledWith(
        mockNotification.id,
        'test-adapter',
        {},
      );
    });

    it('should resolve and persist normalized gitCommitSha at execution time from object factory params', async () => {
      const normalizedGitCommitSha = 'a'.repeat(40);
      const serviceWithGitCommitShaProvider = new VintaSendFactory<Config>().create({
        adapters: [mockAdapter],
        backend: mockBackend,
        logger: mockLogger,
        contextGeneratorsMap: notificationContextgenerators,
        gitCommitShaProvider: mockGitCommitShaProvider,
      });

      mockGitCommitShaProvider.getCurrentGitCommitSha.mockReturnValue(
        normalizedGitCommitSha.toUpperCase(),
      );
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockBackend.persistNotificationUpdate.mockResolvedValue({
        ...mockNotification,
        gitCommitSha: normalizedGitCommitSha,
      });

      await serviceWithGitCommitShaProvider.send(mockNotification);

      expect(mockGitCommitShaProvider.getCurrentGitCommitSha).toHaveBeenCalledTimes(1);
      expect(mockBackend.persistNotificationUpdate).toHaveBeenCalledWith(
        mockNotification.id,
        expect.objectContaining({
          gitCommitSha: normalizedGitCommitSha,
        }),
      );
      expect(mockAdapter.send).toHaveBeenCalledWith(
        expect.objectContaining({
          gitCommitSha: normalizedGitCommitSha,
        }),
        {},
      );
    });

    it('should persist null gitCommitSha when provider resolves null', async () => {
      const serviceWithGitCommitShaProvider = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: false },
        mockGitCommitShaProvider,
      );

      mockGitCommitShaProvider.getCurrentGitCommitSha.mockReturnValue(null);
      mockBackend.persistNotificationUpdate.mockResolvedValue({
        ...mockNotification,
        gitCommitSha: null,
      });
      const notificationWithPreviousSha = {
        ...mockNotification,
        gitCommitSha: 'b'.repeat(40),
      } as unknown as DatabaseNotification<any>;

      await serviceWithGitCommitShaProvider.send(notificationWithPreviousSha);

      expect(mockBackend.persistNotificationUpdate).toHaveBeenCalledWith(
        mockNotification.id,
        expect.objectContaining({
          gitCommitSha: null,
        }),
      );
    });

    it('should throw deterministic error when provider resolves invalid gitCommitSha', async () => {
      const serviceWithGitCommitShaProvider = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: false },
        mockGitCommitShaProvider,
      );

      mockGitCommitShaProvider.getCurrentGitCommitSha.mockReturnValue('invalid-sha');

      await expect(serviceWithGitCommitShaProvider.send(mockNotification)).rejects.toThrow(
        'Invalid gitCommitSha resolved by provider. Expected a 40-character hexadecimal SHA.',
      );
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });
  });

  describe('createNotification', () => {
    const mockNewNotification = {
      notificationType: 'EMAIL' as const,
      contextName: 'testContext' as const,
      contextParameters: {},
      userId: '456',
      title: 'Test Notification',
      bodyTemplate: '/path/to/template',
      subjectTemplate: '/path/to/subject',
      extraParams: {},
      tenant: null,
      contextUsed: null,
      adapterUsed: null,
      status: 'PENDING_SEND' as const,
      sentAt: null,
      readAt: null,
      sendAfter: new Date(),
      gitCommitSha: null,
    };

    it('should create a notification', async () => {
      mockBackend.persistNotification.mockResolvedValue({ ...mockNewNotification, id: '123' });

      const result = await service.createNotification(mockNewNotification);

      expect(mockBackend.persistNotification).toHaveBeenCalledWith(mockNewNotification);
      expect(result.id).toBe('123');
    });

    it('should wait for persistence before sending immediately', async () => {
      const notificationWithNullSendAfter = {
        ...mockNewNotification,
        sendAfter: null,
      };

      let resolvePersist: ((value: any) => void) | undefined;
      const persistPromise = new Promise((resolve) => {
        resolvePersist = resolve;
      });

      mockBackend.persistNotification.mockReturnValue(persistPromise as any);
      vi.spyOn(service, 'send').mockResolvedValue();

      const createPromise = service.createNotification(notificationWithNullSendAfter);

      await Promise.resolve();
      expect(service.send).not.toHaveBeenCalled();

      resolvePersist?.({ ...notificationWithNullSendAfter, id: '123' });
      await createPromise;

      expect(service.send).toHaveBeenCalledWith(
        expect.objectContaining({ id: '123', sendAfter: null }),
      );
    });

    it('should send immediately when sendAfter is in the past', async () => {
      const pastDate = new Date();
      pastDate.setHours(pastDate.getHours() - 1);

      const notification = {
        ...mockNewNotification,
        sendAfter: pastDate,
      };

      mockBackend.persistNotification.mockResolvedValue({ ...notification, id: '123' });
      vi.spyOn(service, 'send').mockResolvedValue();

      await service.createNotification(notification);

      expect(service.send).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching(
          'Notification 123 sent immediately because sendAfter is null or in the past',
        ),
      );
    });

    it('should not send immediately when sendAfter is in the future', async () => {
      const futureDate = new Date();
      futureDate.setHours(futureDate.getHours() + 1);

      const notification = {
        ...mockNewNotification,
        sendAfter: futureDate,
      };

      mockBackend.persistNotification.mockResolvedValue({ ...notification, id: '123' });
      vi.spyOn(service, 'send').mockResolvedValue();

      await service.createNotification(notification);

      expect(service.send).not.toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching(`Notification 123 scheduled for ${futureDate.toISOString()}`),
      );
    });

    it('should log info when notification is created', async () => {
      mockBackend.persistNotification.mockResolvedValue({ ...mockNewNotification, id: '123' });

      await service.createNotification(mockNewNotification);

      expect(mockLogger.info).toHaveBeenCalledWith(logMessageMatching('Notification 123 created'));
    });

    it('should handle notification with null sendAfter date', async () => {
      const notificationWithNullSendAfter = {
        ...mockNewNotification,
        sendAfter: null,
      };

      mockBackend.persistNotification.mockResolvedValue({
        ...notificationWithNullSendAfter,
        id: '123',
      });
      vi.spyOn(service, 'send').mockResolvedValue();

      await service.createNotification(notificationWithNullSendAfter);

      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching(
          'Notification 123 sent immediately because sendAfter is null or in the past',
        ),
      );
      expect(service.send).toHaveBeenCalled();
    });
  });

  describe('delayed send', () => {
    const mockNotification = {
      id: '123',
      notificationType: 'EMAIL' as const,
      contextName: 'testContext',
      contextParameters: {},
      userId: '456',
      title: 'Test Notification',
      bodyTemplate: '/path/to/template',
      subjectTemplate: '/path/to/subject',
      extraParams: {},
      tenant: null,
      contextUsed: null,
      adapterUsed: null,
      status: 'PENDING_SEND' as const,
      sentAt: null,
      readAt: null,
      sendAfter: new Date(),
      gitCommitSha: null,
    };
    it('should handle delayed send with distributed adapter', async () => {
      const distributedAdapter = { ...mockAdapter, enqueueNotifications: true } as any;
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [distributedAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      mockBackend.getNotification.mockResolvedValue(mockNotification);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      await serviceWithQueue.delayedSend('123');

      expect(distributedAdapter.send).toHaveBeenCalled();
      expect(mockBackend.markAsSent).toHaveBeenCalled();
    });

    it('should fail when there are no distributed adapters', async () => {
      mockBackend.getNotification.mockResolvedValue(mockNotification);

      await service.delayedSend('123');

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Delayed send is not supported if there are no distributed adapters'),
      );
    });

    it('should fail when there are no distributed adapters with raiseErrorOnFailedSend enabled', async () => {
      mockBackend.getNotification.mockResolvedValue(mockNotification);
      const serviceWithError = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );

      await expect(serviceWithError.delayedSend('123')).rejects.toThrow(
        new Error('Delayed send is not supported if there are no distributed adapters'),
      );
    });

    it('should handle error when marking notification as sent in delayedSend', async () => {
      const distributedAdapter = { ...mockAdapter, enqueueNotifications: true } as any;
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [distributedAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      mockBackend.getNotification.mockResolvedValue(mockNotification);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockBackend.markAsSent.mockRejectedValue(new Error('Failed to mark as sent'));

      await serviceWithQueue.delayedSend('123');

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error marking notification 123 as sent')),
      );
      expect(distributedAdapter.send).toHaveBeenCalled();
    });

    it('should handle send error and mark as failed in delayedSend', async () => {
      const distributedAdapter = { ...mockAdapter, enqueueNotifications: true } as any;
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [distributedAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      mockBackend.getNotification.mockResolvedValue(mockNotification);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      distributedAdapter.send.mockRejectedValue(new Error('Send failed'));

      await serviceWithQueue.delayedSend('123');

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error sending notification 123')),
      );
      expect(mockBackend.markAsFailed).toHaveBeenCalled();
      expect(mockBackend.markAsSent).not.toHaveBeenCalled();
    });

    it('should handle error when marking as failed in delayedSend', async () => {
      const distributedAdapter = { ...mockAdapter, enqueueNotifications: true } as any;
      const serviceWithQueue = new VintaSendFactory<Config>().create(
        [distributedAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
      );

      mockBackend.getNotification.mockResolvedValue(mockNotification);
      distributedAdapter.send.mockRejectedValue(new Error('Send failed'));
      mockBackend.markAsFailed.mockRejectedValue(new Error('Failed to mark as failed'));

      await serviceWithQueue.delayedSend('123');

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error marking notification 123 as failed')),
      );
      expect(mockBackend.markAsSent).not.toHaveBeenCalled();
    });

    it('should resolve and persist gitCommitSha in delayedSend execution path', async () => {
      const distributedAdapter = { ...mockAdapter, enqueueNotifications: true } as any;
      const serviceWithQueueAndGitCommitShaProvider = new VintaSendFactory<Config>().create(
        [distributedAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        mockQueueService,
        undefined,
        { raiseErrorOnFailedSend: false },
        mockGitCommitShaProvider,
      );

      const normalizedGitCommitSha = 'c'.repeat(40);
      mockGitCommitShaProvider.getCurrentGitCommitSha.mockResolvedValue(normalizedGitCommitSha);
      mockBackend.getNotification.mockResolvedValue(mockNotification);
      mockBackend.persistNotificationUpdate.mockResolvedValue({
        ...mockNotification,
        gitCommitSha: normalizedGitCommitSha,
      });
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      await serviceWithQueueAndGitCommitShaProvider.delayedSend('123');

      expect(mockBackend.persistNotificationUpdate).toHaveBeenCalledWith(
        '123',
        expect.objectContaining({
          gitCommitSha: normalizedGitCommitSha,
        }),
      );
      expect(distributedAdapter.send).toHaveBeenCalledWith(
        expect.objectContaining({ gitCommitSha: normalizedGitCommitSha }),
        {},
      );
    });
  });

  describe('queue operations', () => {
    it('should register queue service', () => {
      service.registerQueueService(mockQueueService);
      // biome-ignore lint/complexity/useLiteralKeys: access to private property for testing
      expect(service['queueService']).toBe(mockQueueService);
    });

    it('should register replication queue service', () => {
      service.registerReplicationQueueService(mockReplicationQueueService);
      // biome-ignore lint/complexity/useLiteralKeys: access to private property for testing
      expect(service['replicationQueueService']).toBe(mockReplicationQueueService);
    });

    it('should create service with replication queue service via object params', () => {
      const serviceWithReplicationQueue = new VintaSendFactory<Config>().create({
        adapters: [mockAdapter],
        backend: mockBackend,
        logger: mockLogger,
        contextGeneratorsMap: notificationContextgenerators,
        replicationQueueService: mockReplicationQueueService,
      });

      // biome-ignore lint/complexity/useLiteralKeys: access to private property for testing
      expect(serviceWithReplicationQueue['replicationQueueService']).toBe(
        mockReplicationQueueService,
      );
    });

    it('should create service without replication queue service by default', () => {
      const serviceWithoutReplicationQueue = new VintaSendFactory<Config>().create({
        adapters: [mockAdapter],
        backend: mockBackend,
        logger: mockLogger,
        contextGeneratorsMap: notificationContextgenerators,
      });

      // biome-ignore lint/complexity/useLiteralKeys: access to private property for testing
      expect(serviceWithoutReplicationQueue['replicationQueueService']).toBeUndefined();
    });

    it('should support deprecated positional overload with replication queue service', () => {
      const serviceWithPositionalReplicationQueue = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: false },
        undefined,
        undefined,
        mockReplicationQueueService,
      );

      // biome-ignore lint/complexity/useLiteralKeys: access to private property for testing
      expect(serviceWithPositionalReplicationQueue['replicationQueueService']).toBe(
        mockReplicationQueueService,
      );
    });
  });

  describe('updateNotification', () => {
    it('should update a notification', async () => {
      const updates = { title: 'Updated Title' };
      mockBackend.persistNotificationUpdate.mockResolvedValue({
        ...mockNotification,
        id: '123',
        ...updates,
      } as unknown as DatabaseNotification<any>);

      const result = await service.updateNotification('123', updates);

      expect(mockBackend.persistNotificationUpdate).toHaveBeenCalledWith('123', updates);
      expect(result).toHaveProperty('title', 'Updated Title');
      expect(mockLogger.info).toHaveBeenCalledWith(logMessageMatching('Notification 123 updated'));
    });
  });

  describe('notification retrieval methods', () => {
    it('should get all future notifications', async () => {
      mockBackend.getAllFutureNotifications.mockResolvedValue([]);
      await service.getAllFutureNotifications();
      expect(mockBackend.getAllFutureNotifications).toHaveBeenCalled();
    });

    it('should get future notifications from user', async () => {
      mockBackend.getFutureNotificationsFromUser.mockResolvedValue([]);
      await service.getFutureNotificationsFromUser('user123', 1, 10);
      expect(mockBackend.getFutureNotificationsFromUser).toHaveBeenCalledWith('user123', 1, 10);
    });

    it('should get all future notifications from user', async () => {
      mockBackend.getAllFutureNotificationsFromUser.mockResolvedValue([]);
      await service.getAllFutureNotificationsFromUser('user123');
      expect(mockBackend.getAllFutureNotificationsFromUser).toHaveBeenCalledWith('user123');
    });

    it('should get future notifications', async () => {
      mockBackend.getFutureNotifications.mockResolvedValue([]);
      await service.getFutureNotifications(1, 10);
      expect(mockBackend.getFutureNotifications).toHaveBeenCalledWith(1, 10);
    });
  });

  describe('notification context handling', () => {
    it('should get notification context', async () => {
      const mockContext = { data: 'test' };
      notificationContextgenerators.testContext.generate.mockReturnValue(mockContext);
      const result = await service.getNotificationContext('testContext', { param: 'value' });
      expect(result).toEqual(mockContext);
    });

    it('should handle null context generation', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue(null);

      const result = await service.getNotificationContext('testContext', { param: 'value' });

      expect(result).toBeNull();
    });
  });

  describe('pending notifications', () => {
    it('should send all pending notifications', async () => {
      const mockPendingNotifications: DatabaseNotification<any>[] = [
        {
          ...mockNotification,
          id: '1',
          notificationType: 'EMAIL',
        } as unknown as DatabaseNotification<any>,
        {
          ...mockNotification,
          id: '2',
          notificationType: 'EMAIL',
        } as unknown as DatabaseNotification<any>,
      ];
      mockBackend.getAllPendingNotifications.mockResolvedValue(mockPendingNotifications);
      notificationContextgenerators.testContext.generate.mockReturnValue({});

      await service.sendPendingNotifications();

      expect(mockBackend.getAllPendingNotifications).toHaveBeenCalled();
      expect(mockAdapter.send).toHaveBeenCalledTimes(2);
    });

    it('should get pending notifications', async () => {
      mockBackend.getPendingNotifications.mockResolvedValue([]);
      await service.getPendingNotifications(1, 10);
      expect(mockBackend.getPendingNotifications).toHaveBeenCalledWith(1, 10);
    });

    it('should handle failed notifications in sendPendingNotifications', async () => {
      const mockPendingNotifications: DatabaseNotification<any>[] = [
        { ...mockNotification, id: '1' } as unknown as DatabaseNotification<any>,
        { ...mockNotification, id: '2' } as unknown as DatabaseNotification<any>,
      ];
      mockBackend.getAllPendingNotifications.mockResolvedValue(mockPendingNotifications);
      notificationContextgenerators.testContext.generate.mockRejectedValue(
        new Error('Context error'),
      );

      await service.sendPendingNotifications();

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error getting context for notification')),
      );
      expect(mockAdapter.send).not.toHaveBeenCalled();
    });

    it('should log success for each pending notification sent', async () => {
      const mockPendingNotifications: DatabaseNotification<any>[] = [
        { ...mockNotification, id: '1' } as unknown as DatabaseNotification<any>,
        { ...mockNotification, id: '2' } as unknown as DatabaseNotification<any>,
      ];
      mockBackend.getAllPendingNotifications.mockResolvedValue(mockPendingNotifications);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      await service.sendPendingNotifications();

      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Generated context for notification 1')),
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Generated context for notification 2')),
      );
    });

    it('should handle notification send failure in sendPendingNotifications', async () => {
      const mockError = new Error('Send failed');
      mockAdapter.send.mockRejectedValue(mockError);
      mockBackend.getAllPendingNotifications.mockResolvedValue([mockNotification]);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      await service.sendPendingNotifications();

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(
          expect.stringContaining(`Error sending notification ${mockNotification.id}`),
        ),
      );
    });

    it('should continue processing other notifications after failure', async () => {
      const notifications: DatabaseNotification<any>[] = [
        { ...mockNotification, id: '1' } as unknown as DatabaseNotification<any>,
        { ...mockNotification, id: '2' } as unknown as DatabaseNotification<any>,
      ];
      mockBackend.getAllPendingNotifications.mockResolvedValue(notifications);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});
      mockAdapter.send
        .mockRejectedValueOnce(new Error('First send failed'))
        .mockResolvedValueOnce();

      await service.sendPendingNotifications();

      expect(mockAdapter.send).toHaveBeenCalledTimes(2);
      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching(expect.stringContaining('Error sending notification 1')),
      );
    });

    it('should log info for each notification context generation', async () => {
      const mockPendingNotifications: DatabaseNotification<any>[] = [
        { ...mockNotification, id: '1' } as unknown as DatabaseNotification<any>,
        { ...mockNotification, id: '2' } as unknown as DatabaseNotification<any>,
      ];
      mockBackend.getAllPendingNotifications.mockResolvedValue(mockPendingNotifications);
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      await service.sendPendingNotifications();

      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching('Generated context for notification 1'),
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching('Generated context for notification 2'),
      );
    });
  });

  describe('notification status management', () => {
    it('should mark notification as read', async () => {
      mockBackend.markAsRead.mockResolvedValue({
        ...mockNotification,
        id: '123',
        readAt: new Date(),
      } as unknown as DatabaseNotification<any>);
      await service.markRead('123');
      expect(mockBackend.markAsRead).toHaveBeenCalledWith('123', true);
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching('Notification 123 marked as read'),
      );
    });

    it('should get unread in-app notifications', async () => {
      mockBackend.filterAllInAppUnreadNotifications.mockResolvedValue([]);
      await service.getInAppUnread('user123');
      expect(mockBackend.filterAllInAppUnreadNotifications).toHaveBeenCalledWith('user123');
    });

    it('should cancel a notification', async () => {
      await service.cancelNotification('123');
      expect(mockBackend.cancelNotification).toHaveBeenCalledWith('123');
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching('Notification 123 cancelled'),
      );
    });
  });

  describe('error handling', () => {
    const serviceWithError = new VintaSendFactory<Config>().create(
      [mockAdapter],
      mockBackend,
      mockLogger,
      notificationContextgenerators,
      undefined,
      undefined,
      { raiseErrorOnFailedSend: true },
    );

    it('should throw error when no adapter found with raiseErrorOnFailedSend enabled', async () => {
      const invalidNotification = {
        id: '123',
        notificationType: 'INVALID',
        contextName: 'testContext',
        contextParameters: {},
      };

      await expect(serviceWithError.send(invalidNotification as any)).rejects.toThrow(
        'No adapter found for notification type INVALID',
      );
    });

    it('should throw error when notification not found in delayed send', async () => {
      mockBackend.getNotification.mockResolvedValue(null);

      await expect(serviceWithError.delayedSend('nonexistent')).rejects.toThrow(
        'Notification nonexistent not found',
      );
    });

    it('should log error when notification not found in delayed send with raiseErrorOnFailedSend disabled', async () => {
      mockBackend.getNotification.mockResolvedValue(null);
      // biome-ignore lint/complexity/useLiteralKeys:any just for testing
      serviceWithError['options']['raiseErrorOnFailedSend'] = false;

      await serviceWithError.delayedSend('nonexistent');

      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Notification nonexistent not found'),
      );
    });
  });

  describe('notification context errors', () => {
    it('should handle context errors with raiseErrorOnFailedSend enabled', async () => {
      const serviceWithError = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );

      const error = new Error('Context generation failed');
      notificationContextgenerators.testContext.generate.mockRejectedValue(error);

      await expect(serviceWithError.send(mockNotification)).rejects.toThrow(error);
    });
  });

  describe('notification retrieval', () => {
    it('should get a single notification', async () => {
      const mockNotif = {
        ...mockAdapter,
        id: '123',
        title: 'Test',
      } as unknown as DatabaseNotification<any>;
      mockBackend.getNotification.mockResolvedValue(mockNotif);

      const result = await service.getNotification('123');
      expect(result).toEqual(mockNotif);
      expect(mockBackend.getNotification).toHaveBeenCalledWith('123', false);
    });

    it('should get a notification for update', async () => {
      await service.getNotification('123', true);
      expect(mockBackend.getNotification).toHaveBeenCalledWith('123', true);
    });
  });

  describe('resendNotification', () => {
    it('should resend a notification with new context', async () => {
      mockBackend.getNotification.mockResolvedValue(mockNotification);
      const newContext = { test: 'new context' };
      notificationContextgenerators.testContext.generate.mockResolvedValue(newContext);
      mockBackend.persistNotification.mockResolvedValue({ ...mockNotification, id: '456' });

      const result = await service.resendNotification('123');

      expect(result?.id).toBe('456');
      expect(mockBackend.persistNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: mockNotification.userId,
          notificationType: mockNotification.notificationType,
          contextName: mockNotification.contextName,
          contextParameters: mockNotification.contextParameters,
          contextUsed: newContext,
        }),
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        logMessageMatching('Notification 456 created for resending notification 123'),
      );
    });

    it('should resend a notification using stored context when specified', async () => {
      const storedContext = { test: 'stored context' };
      const notificationWithContext = {
        ...mockNotification,
        contextUsed: storedContext,
      };
      mockBackend.getNotification.mockResolvedValue(notificationWithContext);
      mockBackend.persistNotification.mockResolvedValue({ ...notificationWithContext, id: '456' });

      const result = await service.resendNotification('123', true);

      expect(result?.id).toBe('456');
      expect(mockBackend.persistNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          contextUsed: storedContext,
        }),
      );
      expect(notificationContextgenerators.testContext.generate).not.toHaveBeenCalled();
    });

    it('should fail when notification is not found', async () => {
      mockBackend.getNotification.mockResolvedValue(null);

      const result = await service.resendNotification('123');

      expect(result).toBeUndefined();
      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Notification 123 not found'),
      );
    });

    it('should fail when notification is scheduled for the future', async () => {
      const futureDate = new Date();
      futureDate.setHours(futureDate.getHours() + 1);
      const scheduledNotification = { ...mockNotification, sendAfter: futureDate };
      mockBackend.getNotification.mockResolvedValue(scheduledNotification);

      const result = await service.resendNotification('123');

      expect(result).toBeUndefined();
      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Notification 123 is scheduled for the future'),
      );
    });

    it('should fail when using stored context but none exists', async () => {
      const notificationWithoutContext = {
        ...mockNotification,
        contextUsed: null,
      };
      mockBackend.getNotification.mockResolvedValue(notificationWithoutContext);

      const result = await service.resendNotification('123', true);

      expect(result).toBeUndefined();
      expect(mockLogger.error).toHaveBeenCalledWith(
        logMessageMatching('Context not found for notification 123'),
      );
    });

    it('should throw errors when raiseErrorOnFailedSend is enabled', async () => {
      const serviceWithError = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );
      mockBackend.getNotification.mockResolvedValue(null);

      await expect(serviceWithError.resendNotification('123')).rejects.toThrow(
        'Notification 123 not found',
      );
    });

    it('should automatically send the resent notification', async () => {
      mockBackend.getNotification.mockResolvedValue(mockNotification);
      const newContext = { test: 'new context' };
      notificationContextgenerators.testContext.generate.mockResolvedValue(newContext);
      const newNotification = { ...mockNotification, id: '456' };
      mockBackend.persistNotification.mockResolvedValue(newNotification);

      await service.resendNotification('123');

      // `resendNotification` starts the send without awaiting it.
      await vi.waitFor(() =>
        expect(mockAdapter.send).toHaveBeenCalledWith(newNotification, newContext),
      );
    });

    it('should not include gitCommitSha in resend payload (system-managed field)', async () => {
      const notificationWithSha = {
        ...mockNotification,
        gitCommitSha: 'a'.repeat(40),
      };
      mockBackend.getNotification.mockResolvedValue(notificationWithSha);
      const newContext = { test: 'new context' };
      notificationContextgenerators.testContext.generate.mockResolvedValue(newContext);
      mockBackend.persistNotification.mockResolvedValue({ ...notificationWithSha, id: '456' });

      await service.resendNotification('123');

      expect(mockBackend.persistNotification).toHaveBeenCalledTimes(1);
      expect(mockBackend.persistNotification).toHaveBeenCalledWith(
        expect.not.objectContaining({
          gitCommitSha: expect.anything(),
        }),
      );
    });

    it('should throw error when notification is scheduled for the future with raiseErrorOnFailedSend enabled', async () => {
      const serviceWithError = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );

      const futureDate = new Date();
      futureDate.setHours(futureDate.getHours() + 1);
      const scheduledNotification = { ...mockNotification, sendAfter: futureDate };
      mockBackend.getNotification.mockResolvedValue(scheduledNotification);

      await expect(serviceWithError.resendNotification('123')).rejects.toThrow(
        'Notification 123 is scheduled for the future',
      );
    });

    it('should throw error when using stored context but none exists with raiseErrorOnFailedSend enabled', async () => {
      const serviceWithError = new VintaSendFactory<Config>().create(
        [mockAdapter],
        mockBackend,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );

      const notificationWithoutContext = {
        ...mockNotification,
        contextUsed: null,
      };
      mockBackend.getNotification.mockResolvedValue(notificationWithoutContext);

      await expect(serviceWithError.resendNotification('123', true)).rejects.toThrow(
        'Context not found for notification 123',
      );
    });
  });

  describe('VintaSend constructor wiring', () => {
    it('throws when there are multiple adapters for the same notification type', () => {
      const duplicateTypeAdapter = {
        ...mockAdapter,
        key: 'duplicate-email-adapter',
      } as any;

      expect(() => {
        new VintaSendFactory<Config>().create(
          [mockAdapter, duplicateTypeAdapter],
          mockBackend,
          mockLogger,
          notificationContextgenerators,
        );
      }).toThrow('Duplicate adapter notification types are not allowed');
    });

    it('injects logger into adapter when constructing VintaSend', () => {
      const adapterMock = {
        injectLogger: vi.fn(),
        injectBackend: vi.fn(),
        notificationType: 'EMAIL',
        key: 'test-adapter',
        getTemplateRenderer: () => mockTemplateRenderer,
      } as any;

      const backendMock = {
        // basic backend stub
      } as any;

      new VintaSendFactory<Config>().create(
        [adapterMock],
        backendMock,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined,
        { raiseErrorOnFailedSend: true },
      );

      expect(adapterMock.injectLogger).toHaveBeenCalledTimes(1);
      expect(adapterMock.injectLogger).toHaveBeenCalledWith(mockLogger);
    });

    it('injects attachment manager into backends that support it when constructing VintaSend', () => {
      const adapterMock = {
        injectLogger: vi.fn(),
        injectBackend: vi.fn(),
        notificationType: 'EMAIL',
        key: 'test-adapter',
        getTemplateRenderer: () => mockTemplateRenderer,
      } as any;

      const backendWithoutInjection = {
        // basic backend stub without injectAttachmentManager
      } as any;

      const backendWithAttachmentInjection = {
        injectAttachmentManager: vi.fn(),
      } as any;

      const mockAttachmentManager = {
        uploadFile: vi.fn(),
        deleteFile: vi.fn(),
        reconstructAttachmentFile: vi.fn(),
      } as any;

      // Test backend without injection - should not throw
      new VintaSendFactory<Config>().create(
        [adapterMock],
        backendWithoutInjection,
        mockLogger,
        notificationContextgenerators,
        undefined,
        mockAttachmentManager,
        { raiseErrorOnFailedSend: true },
      );

      // Backend without the injection method should not be called
      expect((backendWithoutInjection as any).injectAttachmentManager).toBeUndefined();

      // Test backend with injection
      new VintaSendFactory<Config>().create(
        [adapterMock],
        backendWithAttachmentInjection,
        mockLogger,
        notificationContextgenerators,
        undefined,
        mockAttachmentManager,
        { raiseErrorOnFailedSend: true },
      );

      expect(backendWithAttachmentInjection.injectAttachmentManager).toHaveBeenCalledTimes(1);
      expect(backendWithAttachmentInjection.injectAttachmentManager).toHaveBeenCalledWith(
        mockAttachmentManager,
      );
    });

    it('does not inject attachment manager when none is provided', () => {
      const adapterMock = {
        injectLogger: vi.fn(),
        injectBackend: vi.fn(),
        notificationType: 'EMAIL',
        key: 'test-adapter',
        getTemplateRenderer: () => mockTemplateRenderer,
      } as any;

      const backendWithAttachmentInjection = {
        injectAttachmentManager: vi.fn(),
      } as any;

      new VintaSendFactory<Config>().create(
        [adapterMock],
        backendWithAttachmentInjection,
        mockLogger,
        notificationContextgenerators,
        undefined,
        undefined, // No attachment manager
        { raiseErrorOnFailedSend: true },
      );

      // Should not be called when no attachment manager is provided
      expect(backendWithAttachmentInjection.injectAttachmentManager).not.toHaveBeenCalled();
    });

    it('supports object parameter create overload with gitCommitShaProvider', async () => {
      const normalizedGitCommitSha = 'e'.repeat(40);
      mockGitCommitShaProvider.getCurrentGitCommitSha.mockReturnValue(normalizedGitCommitSha);
      mockBackend.persistNotificationUpdate.mockResolvedValue({
        ...mockNotification,
        gitCommitSha: normalizedGitCommitSha,
      });
      notificationContextgenerators.testContext.generate.mockResolvedValue({});

      const serviceWithObjectParams = new VintaSendFactory<Config>().create({
        adapters: [mockAdapter],
        backend: mockBackend,
        logger: mockLogger,
        contextGeneratorsMap: notificationContextgenerators,
        options: { raiseErrorOnFailedSend: true },
        gitCommitShaProvider: mockGitCommitShaProvider,
      });

      await serviceWithObjectParams.send(mockNotification);

      expect(mockGitCommitShaProvider.getCurrentGitCommitSha).toHaveBeenCalledTimes(1);
      expect(mockBackend.persistNotificationUpdate).toHaveBeenCalledWith(
        mockNotification.id,
        expect.objectContaining({ gitCommitSha: normalizedGitCommitSha }),
      );
      expect(mockAdapter.send).toHaveBeenCalledWith(
        expect.objectContaining({ gitCommitSha: normalizedGitCommitSha }),
        expect.anything(),
      );
    });

    it('renders email template from content using explicit context dictionary', async () => {
      const expectedRendered = {
        subject: '<strong>Rendered Subject</strong>',
        body: '<p>Rendered Body</p>',
      };

      mockAdapter.renderFromTemplateContent = vi.fn().mockResolvedValue(expectedRendered);

      const result = await service.renderEmailTemplateFromContent(
        mockNotification,
        {
          subject: 'p #{name}',
          body: 'p Hello #{name}',
        },
        {
          context: { name: 'Hugo' },
        },
      );

      expect(result).toEqual(expectedRendered);
      expect(mockAdapter.renderFromTemplateContent).toHaveBeenCalledWith(
        mockNotification,
        {
          subject: 'p #{name}',
          body: 'p Hello #{name}',
        },
        { name: 'Hugo' },
      );
    });

    it('renders email template from content using context generator input', async () => {
      notificationContextgenerators.testContext.generate.mockResolvedValue({ patientName: 'Ana' });
      mockAdapter.renderFromTemplateContent = vi.fn().mockResolvedValue({
        subject: 'Rendered Subject',
        body: '<p>Rendered Body</p>',
      });

      await service.renderEmailTemplateFromContent(
        mockNotification,
        {
          subject: 'p #{patientName}',
          body: 'p Hello #{patientName}',
        },
        {
          contextName: 'testContext',
          contextParameters: {},
        },
      );

      expect(notificationContextgenerators.testContext.generate).toHaveBeenCalledWith({});
      expect(mockAdapter.renderFromTemplateContent).toHaveBeenCalledWith(
        mockNotification,
        {
          subject: 'p #{patientName}',
          body: 'p Hello #{patientName}',
        },
        { patientName: 'Ana' },
      );
    });

    it('throws when there is no adapter for notification type while rendering from content', async () => {
      const invalidNotification = {
        ...mockNotification,
        notificationType: 'SMS' as const,
        contextName: 'testContext' as const,
      } as DatabaseNotification<Config>;

      await expect(
        service.renderEmailTemplateFromContent(
          invalidNotification,
          {
            subject: 's',
            body: 'b',
          },
          {
            context: {},
          },
        ),
      ).rejects.toThrow('No adapter found for notification type SMS');
    });
  });
});
