import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../services/api';

// Runs an async fetcher function and tracks data, loading, error, and manual refetch state.
const useFetch = (fetcher) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshIndex, setRefreshIndex] = useState(0);

  // Triggers a re-run of the current fetcher function.
  const refetch = useCallback(() => {
    setRefreshIndex((current) => current + 1);
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadData = async () => {
      setLoading(true);
      setError('');

      try {
        const result = await fetcher();
        if (isActive) {
          setData(result);
        }
      } catch (err) {
        if (isActive) {
          setError(getErrorMessage(err, 'Failed to load data.'));
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isActive = false;
    };
  }, [fetcher, refreshIndex]);

  return { data, loading, error, refetch };
};

export default useFetch;
