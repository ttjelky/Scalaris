import { Component } from 'react';
import { t } from '../../i18n';

/** Помилка в одному екрані не має лишати порожню білу сторінку. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="auth-loading-screen" role="alert">
        <h1 className="page-title">{t('Щось зламалося')}</h1>
        <p>{t('Онови сторінку — твої дані на місці.')}</p>
        <button type="button" className="error-reload" onClick={() => window.location.assign('/')}>
          {t('Оновити')}
        </button>
      </div>
    );
  }
}
