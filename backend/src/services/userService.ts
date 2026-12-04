import { ProviderProfile, PublicUserDTO, RequestContext, SavedVehicle, VehicleType } from '../models/types.ts';
import { BookingRepository } from '../repositories/bookingRepository.ts';
import { ProviderListingRepository } from '../repositories/providerRepository.ts';
import { toPublicUserDTO, UserRepository } from '../repositories/userRepository.ts';
import { generateId } from '../utils/crypto.ts';
import { NotFoundError } from '../utils/errors.ts';

export class UserService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly providerRepo: ProviderListingRepository,
    private readonly bookingRepo: BookingRepository
  ) {}

  getMe(ctx: RequestContext): { user: PublicUserDTO; providerProfile: ProviderProfile | null } {
    const user = this.userRepo.findById(ctx.userId);
    if (!user) throw new NotFoundError('User account not found.');
    const providerProfile =
      user.role === 'provider' && user.providerId
        ? this.providerRepo.findProviderById(user.providerId)
        : null;
    return { user: toPublicUserDTO(user), providerProfile };
  }

  updateProfile(ctx: RequestContext, name: string, phone: string): PublicUserDTO {
    const updated = this.userRepo.updateProfile(ctx.userId, name, phone, new Date().toISOString());
    if (!updated) throw new NotFoundError('User account not found.');
    return toPublicUserDTO(updated);
  }

  listVehicles(ctx: RequestContext): SavedVehicle[] {
    return this.bookingRepo.listVehiclesByCustomer(ctx.userId);
  }

  addVehicle(
    ctx: RequestContext,
    payload: { type: VehicleType; registrationNumber: string; nickname: string }
  ): SavedVehicle {
    const vehicle: SavedVehicle = {
      id: generateId('veh'),
      customerId: ctx.userId,
      type: payload.type,
      registrationNumber: payload.registrationNumber.trim().toUpperCase(),
      nickname: payload.nickname,
      createdAt: new Date().toISOString(),
    };
    return this.bookingRepo.createVehicle(vehicle);
  }

  removeVehicle(ctx: RequestContext, vehicleId: string): void {
    const deleted = this.bookingRepo.deleteVehicleByCustomer(vehicleId, ctx.userId);
    if (!deleted) {
      throw new NotFoundError('Saved vehicle not found.');
    }
  }
}
