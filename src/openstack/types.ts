import type { EthertypeEnum } from 'waldur-js-client';

export interface Quota {
  name: string;
  limit: number;
  usage: number;
  limitType?: string;
  required?: number;
}

export type EthernetType = EthertypeEnum;
