export type SpaceId =
  | 'overview'
  | 'people'
  | 'work'
  | 'flow'
  | 'drive'
  | 'connect'
  | 'tools'
  | 'insight'
  | 'ai'
  | 'guard'
  | 'help'
  | 'settings'
  | 'lia';

export interface NavItemConfig {
  id: SpaceId;
  label: string;
  path: string;
  description: string;
  group: 'core' | 'modules' | 'support' | 'system' | 'technical';
}
