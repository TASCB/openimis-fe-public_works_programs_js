import { useEffect, useState } from 'react';
import { decodeId, useGraphqlQuery } from '@openimis/fe-core';
import { DEFAULT_DEBOUNCE_TIME } from '../constants';

// Looks up activity types with the same name (case-insensitive), deleted ones included: names are unique across
// the whole catalogue, so a deleted type blocks its name until it is restored.
// Returns { checking, active, deleted } where active / deleted are the clashing type or null.
export default function useActivityTypeNameCheck(name, excludeId) {
  const trimmed = (name ?? '').trim();
  const [debounced, setDebounced] = useState(trimmed);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(trimmed), DEFAULT_DEBOUNCE_TIME);
    return () => clearTimeout(timer);
  }, [trimmed]);

  const { isLoading, data } = useGraphqlQuery(
    `
    query ActivityTypeNameCheck($name: String) {
      activity(name_Iexact: $name, first: 5) {
        edges { node { id name isDeleted } }
      }
    }
    `,
    { name: debounced },
    { skip: !debounced },
  );

  const matches = (data?.activity?.edges ?? [])
    .map(({ node }) => ({ ...node, id: decodeId(node.id) }))
    .filter((activityType) => activityType.id !== excludeId);

  return {
    checking: !!trimmed && (debounced !== trimmed || isLoading),
    active: matches.find((activityType) => !activityType.isDeleted) ?? null,
    deleted: matches.find((activityType) => activityType.isDeleted) ?? null,
  };
}
