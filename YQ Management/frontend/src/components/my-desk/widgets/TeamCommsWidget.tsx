import React from 'react';
import { TeamChatPanel } from '../../TeamChatPanel';
import { useMyDesk } from '../MyDeskContext';
import { useDeskVisits } from '../queries';

export const TeamCommsWidget = () => {
  const { activeVisit, setActiveVisit } = useMyDesk();
  const { data: activeVisits = [] } = useDeskVisits();

  const handleSelectVisitId = (visitId: string) => {
    const match = activeVisits.find((v) => v.id === visitId);
    if (match) {
      setActiveVisit(match);
    }
  };

  return (
    <TeamChatPanel
      activeVisit={activeVisit}
      onSelectVisitId={handleSelectVisitId}
      className="h-full"
    />
  );
};

