import { useState } from 'react';
import { supabase } from './supabaseClient';

export default function App() {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function testDatabase() {
    setLoading(true);
    setMessage('Connecting...');

    try {
      const { data, error } = await supabase
        .from('connection_test')
        .select('id, message')
        .eq('id', 1)
        .single();

      if (error) {
        throw error;
      }

      setMessage(data.message);
    } catch (error) {
      console.error('Database test failed:', error);
      setMessage(`Connection failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1>Data Science Wiki</h1>

      <button onClick={testDatabase} disabled={loading}>
        {loading ? 'Connecting...' : 'Test database connection'}
      </button>

      <p role="status">{message}</p>
    </main>
  );
}