import { useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { graphqlWithVariables } from '@openimis/fe-core';

/** Sends one GraphQL operation through fe-core and returns its data, or throws its error message. */
export default function usePwpRequest(label = 'PWP_REQUEST') {
  const dispatch = useDispatch();
  return useCallback(async (operation, variables) => {
    const response = await dispatch(graphqlWithVariables(operation, variables, label));
    const payload = response?.payload;
    if (response?.error || payload?.errors?.length) {
      throw new Error(payload?.errors?.map((item) => item.message).join('; ') || payload?.message || 'PWP request failed.');
    }
    return payload?.data;
  }, [dispatch, label]);
}
