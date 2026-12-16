(function (global) {
  function can(user, feature, access) {
    if (!user) return false;
    if (user.is_superadmin && feature !== "document_statistics") return true;
    var perms = user.permissions || {};
    var row = perms[feature];
    if (user.is_superadmin && feature === "document_statistics")
      return !row || !!row[access];
    return !!(row && row[access]);
  }

  function hasAdminAreaAccess(user) {
    if (!user) return false;
    if (user.is_superadmin) return true;
    return (
      can(user, "users", "read") ||
      can(user, "products", "read") ||
      can(user, "platforms", "read") ||
      can(user, "documents", "read") ||
      can(user, "document_statistics", "read") ||
      can(user, "daily_sales_reports", "read") ||
      can(user, "daily_sales_settings", "read") ||
      can(user, "portal_settings", "read")
    );
  }

  function homePath(user) {
    if (!user) return "/login/";
    if (can(user, "users", "read")) return "/admin/users/";
    if (can(user, "products", "read")) return "/admin/products/";
    if (can(user, "platforms", "read")) return "/admin/fuel-stations/";
    if (can(user, "documents", "read")) return "/admin/documents/";
    if (can(user, "daily_sales_reports", "read")) return "/admin/sales/";
    if (can(user, "daily_sales_settings", "read")) return "/admin/sales/settings/";
    if (user.is_superadmin || can(user, "portal_settings", "read"))
      return "/admin/app-configuration/";
    if (can(user, "documents", "execute")) return "/upload-document/";
    return "/login/";
  }

  function roleLabel(userOrRole) {
    if (userOrRole && typeof userOrRole === "object") {
      return (
        userOrRole.role_display_name ||
        fallbackRoleLabel(userOrRole.role)
      );
    }
    return fallbackRoleLabel(userOrRole);
  }

  function fallbackRoleLabel(role) {
    if (role === "superadmin") return "Super Admin";
    if (role === "admin") return "Admin";
    if (role === "operator") return "Supervisor";
    return role || "";
  }

  function usesOtpLogin(userOrRole, roleOptions) {
    if (userOrRole && typeof userOrRole === "object") {
      if (userOrRole.login_method)
        return userOrRole.login_method === "otp";
      return usesOtpLogin(userOrRole.role, roleOptions);
    }
    var option = findRoleOption(userOrRole, roleOptions);
    if (option) return option.login_method === "otp";
    return userOrRole === "operator";
  }

  function canHavePlatform(userOrRole, roleOptions) {
    if (userOrRole && typeof userOrRole === "object") {
      if (typeof userOrRole.can_have_platform === "boolean")
        return !!userOrRole.can_have_platform;
      return canHavePlatform(userOrRole.role, roleOptions);
    }
    var option = findRoleOption(userOrRole, roleOptions);
    if (option) return !!option.can_have_platform;
    return userOrRole === "operator";
  }

  function findRoleOption(slug, roleOptions) {
    if (!slug || !roleOptions) return null;
    for (var i = 0; i < roleOptions.length; i++) {
      if (roleOptions[i].slug === slug) return roleOptions[i];
    }
    return null;
  }

  global.PortalAuthz = {
    can: can,
    hasAdminAreaAccess: hasAdminAreaAccess,
    homePath: homePath,
    roleLabel: roleLabel,
    usesOtpLogin: usesOtpLogin,
    canHavePlatform: canHavePlatform,
    findRoleOption: findRoleOption,
  };
})(window);
