import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Something went wrong.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Multiplayer ErrorBoundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#F7C753] p-6 text-center">
          <div className="pixel-border w-full max-w-[360px] bg-[#F2B83B] p-5">
            <h2 className="pixel-text text-lg text-[#661400]">CONNECTION ERROR</h2>
            <p className="mt-2 text-xs font-bold text-[#4A1800]">
              Could not sync the multiplayer room. Please check your internet and try again.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onReset?.();
              }}
              className="pixel-text pixel-border pixel-border-pressed mt-4 w-full cursor-pointer bg-[#6D1800] py-2.5 text-sm text-[#F7C753]"
            >
              BACK TO MENU
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
