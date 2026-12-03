import useToastContext, { ToastProvider, type Toast, type ToastType } from '@/context/ToastContext';
import ToastContainer from '@/components/common/ToastContainer';

// Re-export everything from context
export { ToastProvider };
export type { Toast, ToastType };

// Re-export ToastContainer
export { ToastContainer };

// useToast hook - wrapper to match the pattern used by other hooks
const useToast = useToastContext;

export default useToast;