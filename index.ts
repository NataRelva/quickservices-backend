// backend/index.ts
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { v4 as uuidv4 } from 'uuid';

// ========================================================================
// 1. TIPOS E INTERFACES
// ========================================================================

enum UrgencyLevel {
  LOW = 'low',
  MEDIUM = 'medium', 
  HIGH = 'high',
  EMERGENCY = 'emergency'
}

enum DemandStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

enum MediaType {
  IMAGE = 'image',
  VIDEO = 'video'
}

enum TransactionType {
  PAYMENT = 'payment',
  DEPOSIT = 'deposit',
  REFUND = 'refund'
}

interface Media {
  id: string;
  type: MediaType;
  url: string;
  alt: string;
  file?: any; // Para uploads temporários
}

interface Demand {
  id: string;
  title: string;
  description: string;
  category: string;
  urgency: UrgencyLevel;
  budget: number;
  location: string;
  status: DemandStatus;
  createdAt: Date;
  updatedAt: Date;
  offers: number;
  media: Media[];
  estimatedCost: number;
  materialCost: number;
  userId: string;
}

interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  rating: number;
  balance: number;
  securityEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface Transaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  status: string;
  type: TransactionType;
  userId: string;
  createdAt: Date;
}

interface CreateDemandRequest {
  title: string;
  description: string;
  category: string;
  urgency: UrgencyLevel;
  budget: number;
  location: string;
  media: Media[];
}

interface UpdateUserRequest {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  securityEnabled?: boolean;
}

interface UpdateBalanceRequest {
  balance?: number;
  amount?: number;
  type?: 'deposit' | 'withdraw';
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  total?: number;
  errors?: string[];
}

// ========================================================================
// 2. DADOS MOCKADOS
// ========================================================================

const createMedia = (title: string, count: number): Media[] => {
  const media: Media[] = [];
  if (title.includes('Encanador')) {
    media.push({ 
      id: uuidv4(), 
      type: MediaType.VIDEO, 
      url: '/api/media/video1.mp4', 
      alt: 'Vídeo do vazamento' 
    });
  }
  for (let i = 1; i <= count; i++) {
    media.push({ 
      id: uuidv4(), 
      type: MediaType.IMAGE, 
      url: `https://picsum.photos/400/250?random=${Date.now() + i + title.length}`, 
      alt: `${title} - Foto ${i}` 
    });
  }
  return media;
};

const mockUser: User = {
  id: uuidv4(),
  name: 'João Silva',
  email: 'joao@email.com',
  phone: '(11) 98765-4321',
  address: 'Rua das Flores, 100 - Centro, SP',
  rating: 4.8,
  balance: 1245.00,
  securityEnabled: true,
  createdAt: new Date(),
  updatedAt: new Date()
};

const mockDemands: Demand[] = [
  {
    id: uuidv4(),
    title: 'Encanador para vazamento na cozinha',
    description: 'Vazamento sob a pia da cozinha. Necessário ver o vídeo para melhor avaliação.',
    category: 'plumbing',
    urgency: UrgencyLevel.HIGH,
    budget: 150.00,
    location: 'São Paulo, SP',
    status: DemandStatus.OPEN,
    createdAt: new Date(),
    updatedAt: new Date(),
    offers: 3,
    media: createMedia('Encanador', 2),
    estimatedCost: 300.00,
    materialCost: 50.00,
    userId: mockUser.id
  },
  {
    id: uuidv4(),
    title: 'Montagem de armário e estante',
    description: 'Montagem de armário de cozinha e estante de livros. Peças já disponíveis.',
    category: 'assembly',
    urgency: UrgencyLevel.MEDIUM,
    budget: 200.00,
    location: 'Rio de Janeiro, RJ',
    status: DemandStatus.OPEN,
    createdAt: new Date(Date.now() - 86400000),
    updatedAt: new Date(Date.now() - 86400000),
    offers: 5,
    media: createMedia('Montagem', 3),
    estimatedCost: 250.00,
    materialCost: 0.00,
    userId: mockUser.id
  }
];

const mockTransactions: Transaction[] = [
  {
    id: uuidv4(),
    date: '2025-10-10',
    description: 'Pagamento Serviço #342',
    amount: -250.00,
    status: 'completed',
    type: TransactionType.PAYMENT,
    userId: mockUser.id,
    createdAt: new Date('2025-10-10')
  },
  {
    id: uuidv4(),
    date: '2025-10-05',
    description: 'Recarga de Saldo',
    amount: 500.00,
    status: 'completed',
    type: TransactionType.DEPOSIT,
    userId: mockUser.id,
    createdAt: new Date('2025-10-05')
  },
  {
    id: uuidv4(),
    date: '2025-09-28',
    description: 'Reembolso Demanda #330',
    amount: 75.00,
    status: 'completed',
    type: TransactionType.REFUND,
    userId: mockUser.id,
    createdAt: new Date('2025-09-28')
  }
];

// ========================================================================
// 3. MODELOS E VALIDAÇÃO
// ========================================================================

class DemandModel {
  static validate(data: CreateDemandRequest): string[] {
    const errors: string[] = [];
    
    if (!data.title || data.title.trim().length < 5) {
      errors.push('Título deve ter pelo menos 5 caracteres');
    }
    
    if (!data.description || data.description.trim().length < 10) {
      errors.push('Descrição deve ter pelo menos 10 caracteres');
    }
    
    if (!data.category) {
      errors.push('Categoria é obrigatória');
    }
    
    if (!data.urgency) {
      errors.push('Urgência é obrigatória');
    }
    
    if (!data.budget || data.budget <= 0) {
      errors.push('Orçamento deve ser maior que zero');
    }
    
    if (!data.location) {
      errors.push('Localização é obrigatória');
    }
    
    return errors;
  }

  static create(data: CreateDemandRequest, userId: string): Demand {
    return {
      id: uuidv4(),
      ...data,
      status: DemandStatus.OPEN,
      createdAt: new Date(),
      updatedAt: new Date(),
      offers: 0,
      estimatedCost: data.budget * 1.2,
      materialCost: data.budget * 0.2,
      userId,
      media: data.media.map(media => ({
        ...media,
        file: undefined // Remove o arquivo temporário
      }))
    };
  }
}

// ========================================================================
// 4. ESTADO DA APLICAÇÃO
// ========================================================================

interface AppState {
  user: User;
  demands: Demand[];
  transactions: Transaction[];
}

let appState: AppState = {
  user: { ...mockUser },
  demands: [...mockDemands],
  transactions: [...mockTransactions]
};

// ========================================================================
// 5. CONTROLADORES
// ========================================================================

class DemandsController {
  static getAllDemands(req: Request, res: Response) {
    try {
      const { status, category, urgency } = req.query;
      let filteredDemands = appState.demands;

      // Aplicar filtros
      if (status) {
        filteredDemands = filteredDemands.filter(demand => demand.status === status);
      }
      if (category) {
        filteredDemands = filteredDemands.filter(demand => demand.category === category);
      }
      if (urgency) {
        filteredDemands = filteredDemands.filter(demand => demand.urgency === urgency);
      }

      // Ordenar por data de criação (mais recentes primeiro)
      filteredDemands.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const response: ApiResponse<Demand[]> = {
        success: true,
        data: filteredDemands,
        total: filteredDemands.length
      };

      res.json(response);
    } catch (error) {
      console.error('Erro ao buscar demandas:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao buscar demandas'
      };
      res.status(500).json(response);
    }
  }

  static getDemandById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const demand = appState.demands.find(d => d.id === id);

      if (!demand) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Demanda não encontrada'
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Demand> = {
        success: true,
        data: demand
      };

      res.json(response);
    } catch (error) {
      console.error('Erro ao buscar demanda:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao buscar demanda'
      };
      res.status(500).json(response);
    }
  }

  static createDemand(req: Request, res: Response) {
    try {
      const demandData: CreateDemandRequest = req.body;

      // Validar dados
      const validationErrors = DemandModel.validate(demandData);
      if (validationErrors.length > 0) {
        const response: ApiResponse<null> = {
          success: false,
          errors: validationErrors
        };
        return res.status(400).json(response);
      }

      // Criar nova demanda
      const newDemand = DemandModel.create(demandData, appState.user.id);
      
      // Adicionar ao estado
      appState.demands.unshift(newDemand);

      // Simular latência
      setTimeout(() => {
        const response: ApiResponse<Demand> = {
          success: true,
          data: newDemand,
          message: 'Demanda criada com sucesso'
        };
        res.status(201).json(response);
      }, 300);

    } catch (error) {
      console.error('Erro ao criar demanda:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao criar demanda'
      };
      res.status(500).json(response);
    }
  }

  static updateDemand(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const updates: Partial<Demand> = req.body;
      
      const demandIndex = appState.demands.findIndex(d => d.id === id);
      
      if (demandIndex === -1) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Demanda não encontrada'
        };
        return res.status(404).json(response);
      }

      // Atualizar demanda
      appState.demands[demandIndex] = {
        ...appState.demands[demandIndex],
        ...updates,
        updatedAt: new Date()
      };

      const response: ApiResponse<Demand> = {
        success: true,
        data: appState.demands[demandIndex],
        message: 'Demanda atualizada com sucesso'
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao atualizar demanda:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao atualizar demanda'
      };
      res.status(500).json(response);
    }
  }

  static deleteDemand(req: Request, res: Response) {
    try {
      const { id } = req.params;
      
      const demandIndex = appState.demands.findIndex(d => d.id === id);
      
      if (demandIndex === -1) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Demanda não encontrada'
        };
        return res.status(404).json(response);
      }

      // Remover demanda
      const deletedDemand = appState.demands.splice(demandIndex, 1)[0];

      const response: ApiResponse<Demand> = {
        success: true,
        data: deletedDemand,
        message: 'Demanda deletada com sucesso'
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao deletar demanda:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao deletar demanda'
      };
      res.status(500).json(response);
    }
  }

  static updateDemandStatus(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const validStatuses = Object.values(DemandStatus);
      if (!validStatuses.includes(status)) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Status inválido'
        };
        return res.status(400).json(response);
      }

      const demandIndex = appState.demands.findIndex(d => d.id === id);
      
      if (demandIndex === -1) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Demanda não encontrada'
        };
        return res.status(404).json(response);
      }

      appState.demands[demandIndex].status = status;
      appState.demands[demandIndex].updatedAt = new Date();

      const response: ApiResponse<Demand> = {
        success: true,
        data: appState.demands[demandIndex],
        message: `Status da demanda atualizado para ${status}`
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao atualizar status:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao atualizar status'
      };
      res.status(500).json(response);
    }
  }
}

class UsersController {
  static getUserProfile(req: Request, res: Response) {
    try {
      const response: ApiResponse<User> = {
        success: true,
        data: appState.user
      };
      res.json(response);
    } catch (error) {
      console.error('Erro ao buscar perfil:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao buscar perfil'
      };
      res.status(500).json(response);
    }
  }

  static updateUserProfile(req: Request, res: Response) {
    try {
      const updates: UpdateUserRequest = req.body;
      
      // Validar campos permitidos
      const allowedFields = ['name', 'email', 'phone', 'address', 'securityEnabled'];
      const invalidFields = Object.keys(updates).filter(field => !allowedFields.includes(field));
      
      if (invalidFields.length > 0) {
        const response: ApiResponse<null> = {
          success: false,
          error: `Campos não permitidos: ${invalidFields.join(', ')}`
        };
        return res.status(400).json(response);
      }

      // Atualizar usuário
      appState.user = {
        ...appState.user,
        ...updates,
        updatedAt: new Date()
      };

      const response: ApiResponse<User> = {
        success: true,
        data: appState.user,
        message: 'Perfil atualizado com sucesso'
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao atualizar perfil'
      };
      res.status(500).json(response);
    }
  }

  static updateUserBalance(req: Request, res: Response) {
    try {
      const { balance, amount, type = 'deposit' }: UpdateBalanceRequest = req.body;

      let newBalance: number;

      if (typeof balance === 'number') {
        // Definir saldo diretamente
        newBalance = balance;
      } else if (typeof amount === 'number') {
        // Adicionar/subtrair valor
        if (type === 'deposit') {
          newBalance = appState.user.balance + amount;
        } else if (type === 'withdraw') {
          newBalance = appState.user.balance - amount;
        } else {
          const response: ApiResponse<null> = {
            success: false,
            error: 'Tipo de operação inválido'
          };
          return res.status(400).json(response);
        }
      } else {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Dados de saldo inválidos'
        };
        return res.status(400).json(response);
      }

      // Validar saldo mínimo
      if (newBalance < 0) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Saldo não pode ser negativo'
        };
        return res.status(400).json(response);
      }

      appState.user.balance = newBalance;
      appState.user.updatedAt = new Date();

      // Criar transação para o histórico
      const transaction: Transaction = {
        id: uuidv4(),
        date: new Date().toISOString().split('T')[0],
        description: type === 'deposit' ? 'Recarga de Saldo' : 'Retirada de Saldo',
        amount: type === 'deposit' ? amount! : -amount!,
        status: 'completed',
        type: type === 'deposit' ? TransactionType.DEPOSIT : TransactionType.PAYMENT,
        userId: appState.user.id,
        createdAt: new Date()
      };

      appState.transactions.unshift(transaction);

      const response: ApiResponse<{ user: User; transaction: Transaction }> = {
        success: true,
        data: {
          user: appState.user,
          transaction
        },
        message: 'Saldo atualizado com sucesso'
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao atualizar saldo:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao atualizar saldo'
      };
      res.status(500).json(response);
    }
  }
}

class TransactionsController {
  static getUserTransactions(req: Request, res: Response) {
    try {
      const { type, status, startDate, endDate } = req.query;
      let filteredTransactions = appState.transactions.filter(t => t.userId === appState.user.id);

      // Aplicar filtros
      if (type) {
        filteredTransactions = filteredTransactions.filter(t => t.type === type);
      }
      if (status) {
        filteredTransactions = filteredTransactions.filter(t => t.status === status);
      }
      if (startDate) {
        filteredTransactions = filteredTransactions.filter(t => new Date(t.date) >= new Date(startDate as string));
      }
      if (endDate) {
        filteredTransactions = filteredTransactions.filter(t => new Date(t.date) <= new Date(endDate as string));
      }

      // Ordenar por data (mais recentes primeiro)
      filteredTransactions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      // Calcular totais
      const totals = {
        deposits: filteredTransactions.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0),
        payments: filteredTransactions.filter(t => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0)
      };

      const response: ApiResponse<{ transactions: Transaction[]; totals: any }> = {
        success: true,
        data: {
          transactions: filteredTransactions,
          totals
        },
        total: filteredTransactions.length
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao buscar transações:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao buscar transações'
      };
      res.status(500).json(response);
    }
  }

  static getTransactionById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const transaction = appState.transactions.find(t => t.id === id && t.userId === appState.user.id);

      if (!transaction) {
        const response: ApiResponse<null> = {
          success: false,
          error: 'Transação não encontrada'
        };
        return res.status(404).json(response);
      }

      const response: ApiResponse<Transaction> = {
        success: true,
        data: transaction
      };

      res.json(response);

    } catch (error) {
      console.error('Erro ao buscar transação:', error);
      const response: ApiResponse<null> = {
        success: false,
        error: 'Erro interno ao buscar transação'
      };
      res.status(500).json(response);
    }
  }
}

// ========================================================================
// 6. CONFIGURAÇÃO DO EXPRESS
// ========================================================================

const app = express();
const PORT = process.env.PORT || 5000;

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100 // limite de 100 requests por windowMs
});

// Middlewares
app.use(helmet());
app.use(compression());
app.use(limiter);
app.use(morgan('combined'));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ========================================================================
// 7. ROTAS
// ========================================================================

// Health Check
app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Rota para dados iniciais (mantendo compatibilidade com frontend atual)
app.get('/api/data', (req: Request, res: Response) => {
  try {
    // Simular latência de rede
    setTimeout(() => {
      const response: ApiResponse<AppState> = {
        success: true,
        data: appState
      };
      res.json(response);
    }, 500);
  } catch (error) {
    console.error('Erro ao buscar dados iniciais:', error);
    const response: ApiResponse<null> = {
      success: false,
      error: 'Não foi possível carregar os dados. Tente novamente.'
    };
    res.status(500).json(response);
  }
});

// Rotas de demandas
app.get('/api/demands', DemandsController.getAllDemands);
app.get('/api/demands/:id', DemandsController.getDemandById);
app.post('/api/demands', DemandsController.createDemand);
app.put('/api/demands/:id', DemandsController.updateDemand);
app.delete('/api/demands/:id', DemandsController.deleteDemand);
app.patch('/api/demands/:id/status', DemandsController.updateDemandStatus);

// Rotas de usuários
app.get('/api/users/profile', UsersController.getUserProfile);
app.put('/api/users/profile', UsersController.updateUserProfile);
app.patch('/api/users/balance', UsersController.updateUserBalance);

// Rotas de transações
app.get('/api/transactions', TransactionsController.getUserTransactions);
app.get('/api/transactions/:id', TransactionsController.getTransactionById);

// ========================================================================
// 8. MIDDLEWARE DE ERRO E ROTA 404
// ========================================================================

// Middleware de tratamento de erros
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Erro no servidor:', error);
  const response: ApiResponse<null> = {
    success: false,
    error: 'Erro interno do servidor',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Algo deu errado'
  };
  res.status(500).json(response);
});

// Rota 404
app.use((req: Request, res: Response) => {
  const response: ApiResponse<null> = {
    success: false,
    error: 'Rota não encontrada'
  };
  res.status(404).json(response);
});

// ========================================================================
// 9. INICIALIZAÇÃO DO SERVIDOR
// ========================================================================

app.listen(PORT, () => {
  console.log(`🚀 Servidor QuickServices Backend rodando na porta ${PORT}`);
  console.log(`📊 Ambiente: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`📝 API Base URL: http://localhost:${PORT}/api`);
  console.log(`👤 Usuário mock: ${appState.user.name} (${appState.user.email})`);
  console.log(`📋 Total de demandas: ${appState.demands.length}`);
  console.log(`💰 Saldo do usuário: R$ ${appState.user.balance.toFixed(2)}`);
});

// ========================================================================
// 10. CONFIGURAÇÃO DO PACKAGE.JSON (para referência)
// ========================================================================

/*
// package.json
{
  "name": "quickservices-backend",
  "version": "1.0.0",
  "description": "Backend TypeScript para o QuickServices",
  "main": "index.js",
  "scripts": {
    "start": "node dist/index.js",
    "dev": "ts-node index.ts",
    "build": "tsc",
    "test": "jest"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "helmet": "^7.1.0",
    "morgan": "^1.10.0",
    "compression": "^1.7.4",
    "express-rate-limit": "^7.1.5",
    "uuid": "^9.0.1"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/cors": "^2.8.17",
    "@types/helmet": "^4.0.0",
    "@types/morgan": "^1.9.9",
    "@types/compression": "^1.7.5",
    "@types/express-rate-limit": "^5.1.3",
    "@types/uuid": "^9.0.7",
    "typescript": "^5.3.3",
    "ts-node": "^10.9.1"
  }
}
*/

export default app;