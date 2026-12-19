import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import DeploymentList from '../components/DeploymentList';

const sampleDeployments = [
  {
    _id: 'dep-1',
    serviceName: 'payments-api',
    version: '1.4.0',
    environment: 'production',
    status: 'success',
    deployedBy: 'Alice Dev',
    deployedAt: '2026-01-10T10:00:00.000Z',
    notes: 'Smooth rollout',
  },
];

describe('DeploymentList', () => {
  test('renders loading state', () => {
    render(
      <DeploymentList
        deployments={[]}
        loading={true}
        error=""
        onRetry={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByRole('status')).toHaveTextContent(/loading deployments/i);
  });

  test('renders error state and invokes retry handler', async () => {
    const user = userEvent.setup();
    const handleRetry = vi.fn();

    render(
      <DeploymentList
        deployments={[]}
        loading={false}
        error="Failed to load deployments."
        onRetry={handleRetry}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load deployments.');
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  test('renders empty state when there are no deployments', () => {
    render(
      <DeploymentList
        deployments={[]}
        loading={false}
        error=""
        onRetry={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText(/no deployments found/i)).toBeInTheDocument();
  });

  test('renders rows and triggers edit and delete callbacks', async () => {
    const user = userEvent.setup();
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();

    render(
      <DeploymentList
        deployments={sampleDeployments}
        loading={false}
        error=""
        onRetry={vi.fn()}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />
    );

    expect(screen.getByText('payments-api')).toBeInTheDocument();
    expect(screen.getByText('1.4.0')).toBeInTheDocument();
    expect(screen.getByText('Smooth rollout')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit/i }));
    expect(handleEdit).toHaveBeenCalledWith(sampleDeployments[0]);

    await user.click(screen.getByRole('button', { name: /delete/i }));
    expect(handleDelete).toHaveBeenCalledWith(sampleDeployments[0]);
  });
});
