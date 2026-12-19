import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

// Renders the shared navigation bar and main container around protected pages.
const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Returns the active CSS class for the current navigation link.
  const getNavLinkClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

  // Logs the user out and redirects to the login page.
  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/dashboard" className="brand">
            OpsBoard
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            <NavLink to="/dashboard" className={getNavLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/deployments" className={getNavLinkClass}>
              Deployments
            </NavLink>
            <NavLink to="/incidents" className={getNavLinkClass}>
              Incidents
            </NavLink>
          </nav>

          <div className="nav-user">
            <span>{user?.name}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="page-container">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
