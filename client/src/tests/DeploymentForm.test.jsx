import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import DeploymentForm from '../components/DeploymentForm';

describe('DeploymentForm', () => {
  test('shows validation errors and skips submit when required fields are empty', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<DeploymentForm onSubmit={handleSubmit} />);

    await user.click(screen.getByRole('button', { name: /create deployment/i }));

    expect(screen.getByText('Service name is required.')).toBeInTheDocument();
    expect(screen.getByText('Version is required.')).toBeInTheDocument();
    expect(screen.getByText('Deployed by is required.')).toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  test('submits normalized values for a valid new deployment', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn().mockResolvedValue(undefined);

    render(<DeploymentForm defaultDeployedBy="Alice Dev" onSubmit={handleSubmit} />);

    await user.type(screen.getByLabelText(/service name/i), '  payments-api  ');
    await user.type(screen.getByLabelText(/version/i), '  2.1.0  ');
    await user.selectOptions(screen.getByLabelText(/environment/i), 'production');
    await user.selectOptions(screen.getByLabelText(/^status$/i), 'failed');
    await user.type(screen.getByLabelText(/notes/i), '  Canary error spike  ');

    await user.click(screen.getByRole('button', { name: /create deployment/i }));

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit).toHaveBeenCalledWith({
      serviceName: 'payments-api',
      version: '2.1.0',
      environment: 'production',
      status: 'failed',
      deployedBy: 'Alice Dev',
      notes: 'Canary error spike',
    });
  });

  test('prefills existing deployment in edit mode and handles cancel', async () => {
    const user = userEvent.setup();
    const handleCancel = vi.fn();
    const existingDeployment = {
      _id: 'dep-1',
      serviceName: 'auth-service',
      version: '1.0.5',
      environment: 'staging',
      status: 'rolled-back',
      deployedBy: 'Bob Dev',
      deployedAt: '2026-01-10T10:00:00.000Z',
      notes: 'Rollback completed',
    };

    render(
      <DeploymentForm
        initialData={existingDeployment}
        onSubmit={vi.fn()}
        onCancel={handleCancel}
      />
    );

    expect(screen.getByRole('heading', { name: /edit deployment/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/service name/i)).toHaveValue('auth-service');
    expect(screen.getByLabelText(/version/i)).toHaveValue('1.0.5');

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(handleCancel).toHaveBeenCalledTimes(1);
  });
});
