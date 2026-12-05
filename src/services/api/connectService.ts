import type { WorkspaceChannel } from '../../types/workspace';
import { apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface ChannelMessage {
  id: string;
  channelId: string;
  organizationId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export const connectService = {
  async listChannels(organizationId: string): Promise<WorkspaceChannel[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceChannel[]>(
      PLANNED_MODULE_ENDPOINTS.connect.channels(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async listMessages(
    organizationId: string,
    channelId: string
  ): Promise<ChannelMessage[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<ChannelMessage[]>(
      PLANNED_MODULE_ENDPOINTS.connect.messages(orgId, channelId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async sendMessage(
    organizationId: string,
    channelId: string,
    content: string
  ): Promise<ChannelMessage> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<ChannelMessage>(
      PLANNED_MODULE_ENDPOINTS.connect.messages(orgId, channelId),
      { content },
      { requiresAuth: true }
    );
    return res.data;
  },
};
