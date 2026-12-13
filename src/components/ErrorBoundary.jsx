import { Component, Fragment } from 'react';

// Аккуратная граница ошибок для экранов приложения. Если рендер или эффект
// экрана падает, пользователь видит понятное сообщение и кнопку повтора,
// а шапка, вкладки и сохранённые данные остаются на месте.
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, resetKey: 0 };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error(
      `Ошибка экрана «${this.props.label || 'приложение'}»:`,
      error,
      info,
    );
  }

  handleRetry = () => {
    this.setState((state) => ({
      hasError: false,
      resetKey: state.resetKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-error" role="alert">
          <div className="app-error__card">
            <p className="app-error__title">Этот экран временно недоступен</p>
            <p className="app-error__text">
              Данные гардероба сохранены. Попробуйте ещё раз или переключите
              вкладку — остальная часть приложения продолжит работать.
            </p>
            <button
              type="button"
              className="app-error__retry"
              onClick={this.handleRetry}
            >
              Попробовать снова
            </button>
          </div>
        </div>
      );
    }

    return (
      <Fragment key={this.state.resetKey}>
        {this.props.children}
      </Fragment>
    );
  }
}
