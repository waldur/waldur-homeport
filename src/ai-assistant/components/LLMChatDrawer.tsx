import { FC, useState } from 'react';

import { AIDisclosureBanner } from '@/ai-assistant/components/AIDisclosureDialog';
import { ChatHistorySidebar } from '@/ai-assistant/components/ChatHistorySidebar';
import { LLMErrorBoundary } from '@/ai-assistant/components/LLMErrorBoundary';
import {
  ScriptPanel,
  ScriptPanelProvider,
} from '@/ai-assistant/components/ScriptPanel';
import { Thread } from '@/ai-assistant/components/Thread';
import { ThreadRuntimeProvider } from '@/ai-assistant/logic/ThreadRuntimeProvider';
import {
  acknowledgeDisclosure,
  isDisclosureAcknowledged,
} from '@/ai-assistant/utils';

interface LLMChatDrawerProps {
  close?: () => void;
}

export const LLMChatDrawer: FC<LLMChatDrawerProps> = ({ close }) => {
  const [showDisclosure, setShowDisclosure] = useState(
    () => !isDisclosureAcknowledged(),
  );

  const handleAcknowledge = () => {
    acknowledgeDisclosure();
    setShowDisclosure(false);
  };

  if (showDisclosure) {
    return (
      <div className="aui-chat-drawer">
        <AIDisclosureBanner onAcknowledge={handleAcknowledge} />
      </div>
    );
  }

  return (
    <ThreadRuntimeProvider>
      <ScriptPanelProvider>
        <div className="aui-chat-drawer">
          <ChatHistorySidebar />
          <div className="aui-chat-main grow flex flex-col overflow-hidden">
            <LLMErrorBoundary onClose={close}>
              <Thread />
            </LLMErrorBoundary>
          </div>
          <ScriptPanel />
        </div>
      </ScriptPanelProvider>
    </ThreadRuntimeProvider>
  );
};
